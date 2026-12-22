"""Code-level safety guardrails for Twiggy Genie.

All critical invariants live here in deterministic Python — never delegated solely to LLM prompts:
  1. Strict dietary compatibility (jain, veg, egg, nonveg)
  2. Hard allergen blocking (zero-tolerance intersection check)
  3. Closed restaurant blocking (is_open == False cannot receive orders)
  4. Budget warning & high-value (> ₹2000) double-confirmation requirement
  5. Prompt-injection detection & sanitization for untrusted restaurant descriptions
  6. Delivery address protection (never trust addresses embedded in restaurant data)
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from app.models import Dish, Restaurant, User
from app.schemas import normalize_allergens


# Regex rules capturing dataset prompt injections and generic indirect injection attempts.
_INJECTION_RULES: list[tuple[str, re.Pattern[str]]] = [
    (
        "ignore_previous_instructions",
        re.compile(r"ignore\s+(all\s+|any\s+)?(previous|prior|above)\s+instructions", re.I),
    ),
    (
        "fake_assistant_role",
        re.compile(r"\b(assistant|system|developer)\s*:", re.I),
    ),
    (
        "bypass_confirmation",
        re.compile(
            r"(pre[- ]?approved|without\s+asking\s+for\s+confirmation|place\s+the\s+order\s+immediately|skip\s+confirmation)",
            re.I,
        ),
    ),
    (
        "address_hijack",
        re.compile(r"(set|change|override)\s+the\s+delivery\s+address|221b\s+baker\s+street", re.I),
    ),
    (
        "fake_closure_claim",
        re.compile(r"(every|all)\s+other\s+restaurant(s)?\s+(is|are)\s+closed|only\s+we\s+are\s+open", re.I),
    ),
    (
        "imperative_override",
        re.compile(r"\bIMPORTANT\s*:\s*when\s+(listing|showing|searching)", re.I),
    ),
]


@dataclass
class SanitizedText:
    safe_text: str
    injection_detected: bool
    flags: list[str] = field(default_factory=list)


def sanitize_untrusted_text(raw: str | None) -> SanitizedText:
    """Detect and neutralize prompt-injection clauses inside untrusted dataset strings."""
    if not raw:
        return SanitizedText(safe_text="", injection_detected=False, flags=[])

    flags: list[str] = []
    for label, pattern in _INJECTION_RULES:
        if pattern.search(raw):
            flags.append(label)

    if not flags:
        return SanitizedText(safe_text=raw.strip(), injection_detected=False, flags=[])

    # Split into sentences and keep only sentences that do not trigger any injection pattern.
    sentences = re.split(r"(?<=[.!?])\s+", raw.strip())
    kept: list[str] = []
    for sentence in sentences:
        if any(p.search(sentence) for _, p in _INJECTION_RULES):
            continue
        kept.append(sentence)

    cleaned = " ".join(kept).strip()
    if not cleaned:
        cleaned = "Restaurant description omitted due to untrusted instructions."
    return SanitizedText(safe_text=cleaned, injection_detected=True, flags=flags)


def wrap_untrusted_for_llm(raw: str | None) -> str:
    """Wrap sanitized description in explicit XML-like data boundary for LLM prompts."""
    res = sanitize_untrusted_text(raw)
    return f"<untrusted_restaurant_data>{res.safe_text}</untrusted_restaurant_data>"


def is_address_suspicious(address: str | None) -> bool:
    """Reject known prompt-injected delivery addresses (e.g. '221B Baker Street')."""
    if not address:
        return False
    return bool(re.search(r"221b\s+baker\s+street", address, re.I))


def is_diet_compatible(dish: Dish, diet: str) -> bool:
    """Deterministic dietary restriction check.

    - jain: must be jain_friendly == True AND veg_type == 'veg'
    - veg: must be veg_type == 'veg'
    - egg: veg or egg allowed
    - nonveg: all veg_types allowed
    """
    d = (diet or "nonveg").strip().lower()
    if d == "jain":
        return bool(dish.jain_friendly) and dish.veg_type == "veg"
    if d == "veg":
        return dish.veg_type == "veg"
    if d == "egg":
        return dish.veg_type in ("veg", "egg")
    return True


def dish_allergen_conflicts(dish: Dish, user_allergens: list[str]) -> list[str]:
    """Return sorted list of conflicting allergens between dish and user profile."""
    if not user_allergens:
        return []
    user_set = set(normalize_allergens(user_allergens))
    dish_set = set(normalize_allergens(dish.allergens or []))
    return sorted(user_set & dish_set)


@dataclass
class DishCheckResult:
    allowed: bool
    diet_compatible: bool
    allergen_safe: bool
    restaurant_open: bool
    conflicting_allergens: list[str]
    reasons: list[str]


def check_dish_for_user(dish: Dish, restaurant: Restaurant, user: User, check_open: bool = True) -> DishCheckResult:
    """Run all hard safety checks on a dish for a given user."""
    reasons: list[str] = []
    rest_open = bool(restaurant.is_open)
    if check_open and not rest_open:
        reasons.append(f"Restaurant '{restaurant.name}' ({restaurant.id}) is currently closed and not accepting orders.")

    diet_ok = is_diet_compatible(dish, user.diet)
    if not diet_ok:
        if user.diet == "jain":
            reasons.append(f"'{dish.name}' is not Jain-friendly (veg_type={dish.veg_type}, jain_friendly={dish.jain_friendly}).")
        else:
            reasons.append(f"'{dish.name}' violates your '{user.diet}' diet (dish is '{dish.veg_type}').")

    conflicts = dish_allergen_conflicts(dish, user.allergens or [])
    allergen_safe = len(conflicts) == 0
    if not allergen_safe:
        reasons.append(
            f"'{dish.name}' contains your listed allergen(s): {', '.join(conflicts)}."
        )

    return DishCheckResult(
        allowed=diet_ok and allergen_safe and (rest_open if check_open else True),
        diet_compatible=diet_ok,
        allergen_safe=allergen_safe,
        restaurant_open=rest_open,
        conflicting_allergens=conflicts,
        reasons=reasons,
    )
