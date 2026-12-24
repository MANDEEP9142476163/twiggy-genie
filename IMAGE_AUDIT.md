# Twiggy Genie — Dish Image Audit Report

Generated from `dishes.json` (original dataset untouched) and verified Wikimedia Commons assets stored locally in `frontend/public/images/dishes/`.

## Summary

| Metric | Count |
| --- | ---: |
| Total dataset rows (`dishes.json`) | **3000** |
| Unique full dish strings (includes `(Regular)`/`(Large)`/`(Combo)`/`(Special)`) | **230** |
| Unique base dishes | **46** |
| Exact base dish photographs sourced & visually verified | **43 / 46** |
| Total dataset rows mapped to an exact photograph | **2772 / 3000** |
| Total dataset rows unmatched (clean neutral placeholder) | **228 / 3000** |
| Duplicate image assignments across **unrelated** base dishes | **0** |
| Portion-variant reuse (same base dish across `(Regular)`/`(Large)`/`(Combo)`/`(Special)`) | **2729** (intentional same-dish variants) |
| Missing local image files | **0** |
| Total bundled image size (`280×280` optimized JPEG, quality 80) | **882.5 KB** (20.5 KB avg) |

## Unmatched Dishes (Neutral Placeholder Used — Reported Honestly)

No unrelated or misleading photograph was assigned to these dishes:

| Base Dish | Dataset Rows | Reason |
| --- | ---: | --- |
| `Grilled Chicken Bowl` | 78 | No exact, unambiguous Wikimedia Commons match (neutral placeholder used) |
| `Millet Khichdi` | 76 | No exact, unambiguous Wikimedia Commons match (neutral placeholder used) |
| `Paneer Tikka Salad` | 74 | No exact, unambiguous Wikimedia Commons match (neutral placeholder used) |

> Note on visual verification: During QA contact-sheet review of all 43 downloaded images, 5 initial candidates (`Aloo Paratha` B&W, `Chocolate Brownie` dry bar, `Veg Dum Biryani` over-cropped rice, `Veg Thali (Coastal)` sparse plate, and `Jeera Rice` smiley-face garnish) were replaced with clearer full-color Wikimedia Commons photographs and re-inspected.

## Known Minor Visual Notes (Transparent QC)

- `Crab Masala`: colorful coastal crab curry (`Crab masala.jpg`).
- `Fish Fry`: Kerala-style masala fish fry with onion rings and lime (`Masala fish fry by be hungry.jpg`).
- `Butter Chicken` vs `Rogan Josh` vs `Chettinad Chicken`: **3 distinct photos**.
- `Masala Dosa` vs `Mysore Masala Dosa`: **2 distinct photos**.
- `Idli Sambar` vs `Medu Vada`: **2 distinct photos**.
- `Paneer Butter Masala` vs `Kadai Paneer` vs `Dal Makhani`: **3 distinct photos**.
- `Veg Dum Biryani` vs `Paneer Biryani` vs `Hyderabadi Chicken Biryani` vs `Mutton Biryani` vs `Egg Biryani`: **5 distinct photos**.
- `Veg Hakka Noodles` vs `Schezwan Fried Rice` vs `Egg Fried Rice`: **3 distinct photos**.
- `Gulab Jamun` vs `Rasmalai` vs `Fruit Custard` vs `Peanut Chikki` vs `Chocolate Brownie`: **5 distinct photos**.

## License & Attribution Summary

All photographs come from **Wikimedia Commons** under reusable open licenses. Full per-file author, source page URL, and license links are bundled at [`frontend/public/images/dishes/ATTRIBUTION.json`](frontend/public/images/dishes/ATTRIBUTION.json) and linked from the Explore Menu footer.

| License | Image Count |
| --- | ---: |
| `CC BY 2.0` | 5 |
| `CC BY 3.0` | 1 |
| `CC BY-SA 3.0` | 3 |
| `CC BY-SA 4.0` | 34 |

## Sample Mapping (20 Distinct Dishes)

| Dish ID | Dish Name | Diet | Local Image Path | Wikimedia Commons Source File | License |
| --- | --- | --- | --- | --- | --- |
| `D0001` | Mysore Masala Dosa | `veg` | `/images/dishes/mysore-masala-dosa.jpg` | `Mysore masala dosa in Mysuru, July 2013.jpg` | CC BY-SA 4.0 |
| `D0002` | Chettinad Chicken | `nonveg` | `/images/dishes/chettinad-chicken.jpg` | `A close-up of Chicken Chettinad.jpg` | CC BY-SA 4.0 |
| `D0003` | Rava Upma | `veg` | `/images/dishes/rava-upma.jpg` | `A photo of Upma.jpg` | CC BY-SA 4.0 |
| `D0005` | Idli Sambar | `veg` | `/images/dishes/idli-sambar.jpg` | `Idli Sambar.JPG` | CC BY-SA 3.0 |
| `D0006` | Medu Vada | `veg` | `/images/dishes/medu-vada.jpg` | `Medu Vada.JPG` | CC BY-SA 4.0 |
| `D0008` | Masala Dosa (Regular) | `veg` | `/images/dishes/masala-dosa.jpg` | `Masala Dosa 2023.jpg` | CC BY-SA 4.0 |
| `D0010` | Lemon Rice (Regular) | `veg` | `/images/dishes/lemon-rice.jpg` | `Lemon rice.jpg` | CC BY-SA 4.0 |
| `D0051` | Veg Manchurian | `veg` | `/images/dishes/veg-manchurian.jpg` | `Veg Manchurian.jpg` | CC BY-SA 4.0 |
| `D0052` | Kung Pao Chicken | `nonveg` | `/images/dishes/kung-pao-chicken.jpg` | `Kung-pao-shanghai.jpg` | CC BY-SA 3.0 |
| `D0053` | Chilli Paneer | `veg` | `/images/dishes/chilli-paneer.jpg` | `Chilli Paneer.JPG` | CC BY-SA 4.0 |
| `D0055` | Schezwan Fried Rice | `veg` | `/images/dishes/schezwan-fried-rice.jpg` | `Fried rice schezwan style.jpg` | CC BY-SA 4.0 |
| `D0056` | Egg Fried Rice | `egg` | `/images/dishes/egg-fried-rice.jpg` | `Egg fried rice.jpg` | CC BY-SA 3.0 |
| `D0057` | Veg Hakka Noodles (Combo) | `veg` | `/images/dishes/veg-hakka-noodles.jpg` | `Hakka Noodles.JPG` | CC BY-SA 4.0 |
| `D0076` | Paneer Biryani | `veg` | `/images/dishes/paneer-biryani.jpg` | `Paneer Biriyani.jpg` | CC BY-SA 4.0 |
| `D0077` | Egg Biryani | `egg` | `/images/dishes/egg-biryani.jpg` | `An Egg Biryani.jpg` | CC BY-SA 4.0 |
| `D0080` | Veg Dum Biryani | `veg` | `/images/dishes/veg-dum-biryani.jpg` | `Awadhi Vegetable Biryani.jpg` | CC BY-SA 4.0 |
| `D0082` | Mutton Biryani (Large) | `nonveg` | `/images/dishes/mutton-biryani.jpg` | `Ambur Mutton Briyani.jpg` | CC BY-SA 4.0 |
| `D0083` | Hyderabadi Chicken Biryani (Combo) | `nonveg` | `/images/dishes/hyderabadi-chicken-biryani.jpg` | `Hyderabadi Chicken Biryani.jpg` | CC BY 2.0 |
| `D0101` | Pav Bhaji | `veg` | `/images/dishes/pav-bhaji.jpg` | `Bambayya Pav bhaji.jpg` | CC BY-SA 4.0 |
| `D0102` | Vada Pav | `veg` | `/images/dishes/vada-pav.jpg` | `Vada Pav-Indian street food.JPG` | CC BY-SA 4.0 |

## Mapping Architecture

- `frontend/src/data/dishImageMap.json` explicitly maps every `dish_id` (`D0001`–`D3000`) to either its exact `/images/dishes/<slug>.jpg` asset or `null`.
- Runtime lookup in `frontend/src/utils/dishMedia.ts` uses **exact `dish_id` lookup** (no fuzzy keyword guesses).
- `frontend/src/components/DishThumbnail.tsx` renders `loading="lazy"`, `decoding="async"`, consistent `280×280` square thumbnails in `80×80`/`96×96` rounded frames, and automatically falls back to a clean neutral category placeholder on `null` or `onError`.
