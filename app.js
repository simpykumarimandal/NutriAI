const mealTypes = ["Breakfast", "Lunch", "Snack", "Dinner"];
const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const baseTips = [
  "Protein at every meal and low-GI carbs for better glucose stability.",
  "Hydration target: 2-3 liters/day unless your doctor advised otherwise.",
  "Prefer whole foods and reduce ultra-processed foods.",
];

const ingredientProfiles = [
  { name: "tofu", protein: 8, tags: ["protein-rich", "plant-protein", "low-glycemic"] },
  { name: "chickpeas", protein: 9, tags: ["protein-rich", "plant-protein", "high-fiber", "low-glycemic"] },
  { name: "paneer", protein: 18, tags: ["protein-rich", "dairy-protein", "low-glycemic"] },
  { name: "lentils", protein: 9, tags: ["protein-rich", "plant-protein", "high-fiber"] },
  { name: "eggs", protein: 13, tags: ["protein-rich", "animal-protein"] },
  { name: "fish", protein: 22, tags: ["protein-rich", "animal-protein", "omega3-rich"] },
  { name: "chicken", protein: 27, tags: ["protein-rich", "animal-protein"] },
  { name: "yogurt", protein: 10, tags: ["protein-rich", "dairy-protein", "gut-friendly"] },
  { name: "beans", protein: 8, tags: ["protein-rich", "plant-protein", "high-fiber"] },
  { name: "nuts", protein: 8, tags: ["heart-healthy-fat", "protein-rich"] },
  { name: "milk", protein: 3, tags: ["dairy-protein"] },
];

const form = document.getElementById("planner-form");
const conditionsSelect = document.getElementById("conditions");
const catalogSizeEl = document.getElementById("catalog-size");
const results = document.getElementById("results");
const strategyEl = document.getElementById("strategy");
const guidesEl = document.getElementById("daily-guides");
const planInsightsEl = document.getElementById("plan-insights");
const weeklyPlanEl = document.getElementById("weekly-plan");
const substitutionsEl = document.getElementById("substitutions");
const groceryListEl = document.getElementById("grocery-list");
const savePlanBtn = document.getElementById("save-plan-btn");
const loadPlanBtn = document.getElementById("load-plan-btn");
const clearPlanBtn = document.getElementById("clear-plan-btn");
const exportPdfBtn = document.getElementById("export-pdf-btn");
const refreshHistoryBtn = document.getElementById("refresh-history-btn");
const planStatusEl = document.getElementById("plan-status");
const planHistoryEl = document.getElementById("plan-history");
const accountNameEl = document.getElementById("accountName");
const assistantQueryEl = document.getElementById("assistant-query");
const assistantAskBtn = document.getElementById("assistant-ask-btn");
const assistantResponseEl = document.getElementById("assistant-response");
const goalTypeEl = document.getElementById("goalType");
const planDurationEl = document.getElementById("planDuration");
const varietyLevelEl = document.getElementById("varietyLevel");
const varietyLabelEl = document.getElementById("varietyLabel");
const randomizeSeedBtn = document.getElementById("randomize-seed-btn");
const ageInputEl = document.getElementById("ageInput");
const genderInputEl = document.getElementById("genderInput");
const weightInputEl = document.getElementById("weightInput");
const heightInputEl = document.getElementById("heightInput");
const bmiInputEl = document.getElementById("bmiInput");
const PLAN_STORAGE_KEY = "dietplanner.lastPlan.v1";
const ACCOUNT_STORAGE_KEY = "dietplanner.account.v1";
let activeFoodsDb = [...window.FOODS_DB];
let latestPlanPayload = null;
let apiMode = false;
let varietySeed = Date.now();
let planGenerationCounter = 0;

bootstrapConditionSelector();
loadExternalFoodDataset();
initializePlanActions();
initializeProfileInputs();

form.addEventListener("submit", (e) => {
  e.preventDefault();

  const dietType = document.getElementById("dietType").value;
  const cuisineType = document.getElementById("cuisineType").value;
  const calorieTarget = clampNumber(document.getElementById("calorieTarget").value, 2000, 800, 4500);
  const goalType = (goalTypeEl.value || "maintain").toLowerCase();
  const profile = readUserProfile();
  const planDuration = (planDurationEl.value || "weekly").toLowerCase();
  const varietyLevel = clampNumber(varietyLevelEl.value, 35, 0, 100);
  const avoidFoodsRaw = document.getElementById("avoidFoods").value.trim().toLowerCase();
  const avoidFoods = avoidFoodsRaw
    ? avoidFoodsRaw.split(",").map((s) => s.trim()).filter(Boolean)
    : [];

  const selectedConditionIds = Array.from(conditionsSelect.selectedOptions).map((o) => o.value);
  const selectedConditions = window.CONDITIONS_DB.filter((c) => selectedConditionIds.includes(c.id));
  const mergedRules = mergeConditionRules(selectedConditions);
  applyGoalRules(mergedRules, goalType);
  planGenerationCounter += 1;
  const activeSeed = varietySeed + planGenerationCounter;
  const rng = createSeededRng(activeSeed);
  const plan = planDuration === "monthly"
    ? generateMonthlyPlan({ dietType, cuisineType, mergedRules, avoidFoods, profile, varietyLevel, rng, seed: activeSeed })
    : generateWeeklyPlan({ dietType, cuisineType, mergedRules, avoidFoods, profile, varietyLevel, rng });

  renderPlan({
    dietType,
    cuisineType,
    calorieTarget,
    profile,
    goalType,
    planDuration,
    varietyLevel,
    varietySeed: activeSeed,
    selectedConditions,
    selectedConditionIds,
    mergedRules,
    avoidFoods,
    plan,
  });
  setPlanStatus("Plan generated. Save it to reuse later.");
});

function initializePlanActions() {
  savePlanBtn.addEventListener("click", saveCurrentPlan);
  loadPlanBtn.addEventListener("click", loadSavedPlan);
  clearPlanBtn.addEventListener("click", clearSavedPlan);
  exportPdfBtn.addEventListener("click", exportPlanAsPdf);
  refreshHistoryBtn.addEventListener("click", refreshPlanHistory);
  planHistoryEl.addEventListener("click", handleHistoryClick);
  accountNameEl.addEventListener("change", onAccountChanged);
  assistantAskBtn.addEventListener("click", onAssistantAsk);
  varietyLevelEl.addEventListener("input", updateVarietyLabel);
  randomizeSeedBtn.addEventListener("click", () => {
    varietySeed = Date.now();
    setPlanStatus("Variety shuffled. Generate again for a new plan.");
  });
  assistantQueryEl.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      onAssistantAsk();
    }
  });
  enableMultiSelectToggle(conditionsSelect);

  hydrateAccountName();
  detectApiMode();

  if (window.localStorage.getItem(PLAN_STORAGE_KEY)) {
    setPlanStatus("Saved plan found. Click 'Load Last Plan' to restore it.");
  }
}

function enableMultiSelectToggle(selectEl) {
  if (!selectEl) return;
  selectEl.addEventListener("mousedown", (event) => {
    const option = event.target;
    if (!(option instanceof HTMLOptionElement)) return;
    event.preventDefault();
    option.selected = !option.selected;
    selectEl.focus();
  });
}

function updateVarietyLabel() {
  const value = clampNumber(varietyLevelEl.value, 35, 0, 100);
  const label =
    value >= 70 ? "High variety" :
    value >= 35 ? "Moderate variety" :
    value >= 15 ? "Low variety" :
    "Very consistent";
  varietyLabelEl.textContent = label;
}

function initializeProfileInputs() {
  [weightInputEl, heightInputEl].forEach((el) => {
    el.addEventListener("input", updateBmiField);
    el.addEventListener("change", updateBmiField);
  });
  updateBmiField();
  updateVarietyLabel();
}

function readUserProfile() {
  const age = clampNumber(ageInputEl.value, 28, 12, 100);
  const gender = (genderInputEl.value || "other").toLowerCase();
  const weightKg = clampNumber(weightInputEl.value, 65, 30, 250);
  const heightCm = clampNumber(heightInputEl.value, 165, 120, 230);
  const bmi = calculateBmi(weightKg, heightCm);
  return { age, gender, weightKg, heightCm, bmi };
}

function updateBmiField() {
  const weightKg = clampNumber(weightInputEl.value, 65, 30, 250);
  const heightCm = clampNumber(heightInputEl.value, 165, 120, 230);
  const bmi = calculateBmi(weightKg, heightCm);
  bmiInputEl.value = bmi.toFixed(1);
}

function calculateBmi(weightKg, heightCm) {
  const heightM = Math.max(1.2, heightCm / 100);
  return weightKg / (heightM * heightM);
}

function onAssistantAsk() {
  const query = (assistantQueryEl.value || "").trim();
  if (!query) {
    assistantResponseEl.innerHTML = "Please enter a request. Example: <em>vegetarian meals for PCOD</em>.";
    return;
  }

  const parsed = parseDietAssistantQuery(query);
  const suggestions = suggestMealsFromQuery(parsed);

  if (!suggestions.length) {
    assistantResponseEl.innerHTML = "No close matches found. Try adding diet type, condition, or cuisine keywords.";
    return;
  }

  assistantResponseEl.innerHTML = `
    <p><strong>Interpreted request:</strong> ${buildAssistantInterpretation(parsed)}</p>
    <ul>${suggestions.map((meal) => `<li>${meal.name} <span>(${meal.mealType})</span></li>`).join("")}</ul>
  `;
}

function parseDietAssistantQuery(query) {
  const text = query.toLowerCase();
  const parsed = {
    dietType: null,
    cuisineType: null,
    mealType: null,
    conditionIds: [],
    keywords: text,
  };

  const dietMap = [
    { key: "vegan", value: "vegan" },
    { key: "vegetarian", value: "vegetarian" },
    { key: "eggetarian", value: "eggetarian" },
    { key: "egg", value: "eggetarian" },
    { key: "non veg", value: "non-veg" },
    { key: "non-veg", value: "non-veg" },
    { key: "high protein", value: "high-protein" },
    { key: "keto", value: "keto" },
    { key: "paleo", value: "paleo" },
    { key: "mediterranean", value: "mediterranean" },
    { key: "dash", value: "dash" },
  ];
  dietMap.forEach((entry) => {
    if (text.includes(entry.key)) parsed.dietType = entry.value;
  });

  const cuisineMap = [
    { key: "indian", value: "indian" },
    { key: "western", value: "western" },
    { key: "french", value: "french" },
    { key: "mix", value: "mix" },
  ];
  cuisineMap.forEach((entry) => {
    if (text.includes(entry.key)) parsed.cuisineType = entry.value;
  });

  const mealTypeMap = [
    { key: "breakfast", value: "Breakfast" },
    { key: "lunch", value: "Lunch" },
    { key: "snack", value: "Snack" },
    { key: "dinner", value: "Dinner" },
  ];
  mealTypeMap.forEach((entry) => {
    if (text.includes(entry.key)) parsed.mealType = entry.value;
  });

  const matchedConditions = window.CONDITIONS_DB
    .filter((condition) => {
      if (text.includes(condition.name.toLowerCase())) return true;
      return (condition.aliases || []).some((alias) => text.includes(alias.toLowerCase()));
    })
    .map((condition) => condition.id);
  parsed.conditionIds = [...new Set(matchedConditions)];

  return parsed;
}

function suggestMealsFromQuery(parsed) {
  const selectedConditions = window.CONDITIONS_DB.filter((c) => parsed.conditionIds.includes(c.id));
  const mergedRules = mergeConditionRules(selectedConditions);

  let candidates = activeFoodsDb.filter((food) => {
    if (parsed.mealType && food.mealType !== parsed.mealType) return false;
    if (parsed.dietType && !matchesDietType(food, parsed.dietType)) return false;
    if (parsed.cuisineType && !isCuisineAllowed(food.cuisines || [], parsed.cuisineType)) return false;
    if (mergedRules.avoidTags.length && hasAny(food.tags || [], mergedRules.avoidTags)) return false;
    return true;
  });

  candidates = uniqueFoodsByMealKey(candidates);
  const ranked = candidates
    .map((food) => ({
      food,
      score: scoreAssistantMeal(food, mergedRules, parsed.keywords),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((x) => x.food);

  return ranked;
}

function scoreAssistantMeal(food, mergedRules, text) {
  let score = 0;
  const nutrients = food.nutrients || {};
  const tags = food.tags || [];

  mergedRules.includeTags.forEach((tag) => {
    if (tags.includes(tag)) score += 10;
  });
  Object.entries(mergedRules.targetNutrients || {}).forEach(([nutrient, weight]) => {
    score += (nutrients[nutrient] || 0) * weight * 0.12;
  });

  if (text.includes("anti inflammatory") || text.includes("inflammation")) {
    if (tags.includes("anti-inflammatory")) score += 14;
  }
  if (text.includes("insulin") && tags.includes("low-glycemic")) score += 12;
  if (text.includes("protein") && (tags.includes("protein-rich") || (nutrients.protein || 0) >= 18)) score += 12;
  if (text.includes("fiber") && (tags.includes("high-fiber") || (nutrients.fiber || 0) >= 7)) score += 10;

  return score;
}

function buildAssistantInterpretation(parsed) {
  const conditions = window.CONDITIONS_DB
    .filter((c) => parsed.conditionIds.includes(c.id))
    .map((c) => c.name);

  const diet = parsed.dietType || "any diet";
  const cuisine = parsed.cuisineType || "any cuisine";
  const mealType = parsed.mealType || "all meal types";
  const conditionText = conditions.length ? conditions.join(", ") : "general wellness";
  return `${diet}, ${cuisine}, ${mealType}, focus: ${conditionText}`;
}

function bootstrapConditionSelector() {
  const sorted = [...window.CONDITIONS_DB].sort((a, b) => a.name.localeCompare(b.name));
  conditionsSelect.innerHTML = sorted
    .map((c) => `<option value="${c.id}">${c.name}</option>`)
    .join("");

  // Common defaults for demo and backward compatibility with your original idea.
  const defaults = new Set(["pcod", "hypothyroidism", "inflammation", "insulin-resistance"]);
  Array.from(conditionsSelect.options).forEach((opt) => {
    if (defaults.has(opt.value)) opt.selected = true;
  });

  updateCatalogLabel();
}

function updateCatalogLabel(extra = "") {
  const suffix = extra ? ` ${extra}` : "";
  catalogSizeEl.textContent = `${window.CONDITIONS_DB.length} conditions loaded | ${activeFoodsDb.length} meals in catalog.${suffix}`;
}

async function loadExternalFoodDataset() {
  try {
    const dietFiles = [
      { label: "all-diets", path: "./datasets/All_Diets.csv" },
      { label: "vegan", path: "./datasets/vegan.csv" },
      { label: "keto", path: "./datasets/keto.csv" },
      { label: "paleo", path: "./datasets/paleo.csv" },
      { label: "mediterranean", path: "./datasets/mediterranean.csv" },
      { label: "dash", path: "./datasets/dash.csv" },
    ];

    const [nutritionRes, ...dietResponses] = await Promise.allSettled([
      fetch("./datasets/Food_and_Nutrition__.csv"),
      ...dietFiles.map((file) => fetch(file.path)),
    ]);

    const importedFoods = [];
    let nutritionCount = 0;
    const dietCounts = {};

    if (nutritionRes.status === "fulfilled" && nutritionRes.value.ok) {
      const nutritionCsv = await nutritionRes.value.text();
      const nutritionFoods = buildFoodsFromNutritionDataset(nutritionCsv);
      importedFoods.push(...nutritionFoods);
      nutritionCount = nutritionFoods.length;
    }

    await Promise.all(
      dietResponses.map(async (res, index) => {
        const dataset = dietFiles[index];
        if (!dataset) return;
        if (res.status !== "fulfilled" || !res.value.ok) return;
        const csv = await res.value.text();
        const foods = buildFoodsFromAllDietsDataset(csv);
        importedFoods.push(...foods);
        dietCounts[dataset.label] = foods.length;
      })
    );

    if (!importedFoods.length) {
      updateCatalogLabel("Using built-in foods (dataset files could not be loaded).");
      return;
    }

    const dedupedImported = dedupeImportedFoods(importedFoods);

    // Merge imported datasets first so weekly plans prefer user's extended catalog.
    activeFoodsDb = [...dedupedImported, ...window.FOODS_DB];
    const dietSummary = Object.entries(dietCounts)
      .map(([label, count]) => `${label}: ${count}`)
      .join(", ");
    updateCatalogLabel(`Imported ${dedupedImported.length} meals (${nutritionCount} nutrition + ${dietSummary}).`);
  } catch (error) {
    updateCatalogLabel("Using built-in foods (dataset import failed).");
  }
}

function dedupeImportedFoods(foods) {
  const byKey = new Map();

  foods.forEach((food) => {
    const mealType = food.mealType || "Unknown";
    const nameKey = toMealKey(food.name || "");
    if (!nameKey) return;
    const key = `${mealType}|${nameKey}`;

    if (!byKey.has(key)) {
      byKey.set(key, { ...food });
      return;
    }

    const current = byKey.get(key);
    const currentScore = estimateNutrientDensity(current.nutrients || {});
    const nextScore = estimateNutrientDensity(food.nutrients || {});

    if (nextScore > currentScore) {
      byKey.set(key, {
        ...food,
        diets: unionValues(current.diets, food.diets),
        planTypes: unionValues(current.planTypes, food.planTypes),
        cuisines: unionValues(current.cuisines, food.cuisines),
        tags: unionValues(current.tags, food.tags),
      });
      return;
    }

    current.diets = unionValues(current.diets, food.diets);
    current.planTypes = unionValues(current.planTypes, food.planTypes);
    current.cuisines = unionValues(current.cuisines, food.cuisines);
    current.tags = unionValues(current.tags, food.tags);
  });

  return [...byKey.values()];
}

function buildFoodsFromNutritionDataset(csvText) {
  const rows = parseCsv(csvText);
  if (!rows.length) return [];

  const dedup = new Map();
  let sequence = 0;

  rows.forEach((row) => {
    const diets = mapDietsFromPreference(row["Dietary Preference"]);
    const mealRows = [
      { type: "Breakfast", name: row["Breakfast Suggestion"] },
      { type: "Lunch", name: row["Lunch Suggestion"] },
      { type: "Snack", name: row["Snack Suggestion"] },
      { type: "Dinner", name: row["Dinner Suggestion"] },
    ];

    mealRows.forEach((meal) => {
      const mealName = normalizeText(meal.name);
      if (!mealName) return;

      const key = `${meal.type}|${mealName.toLowerCase()}`;
      if (!dedup.has(key)) {
        sequence += 1;
        dedup.set(key, {
          id: `csv-${meal.type[0].toLowerCase()}-${sequence}`,
          name: mealName,
          mealType: meal.type,
          diets: [...diets],
          planTypes: ["general"],
          cuisines: inferCuisines(mealName),
          tags: inferTags(mealName, meal.type),
          nutrients: estimateMealNutrients(row),
        });
        return;
      }

      const current = dedup.get(key);
      current.diets = unionValues(current.diets, diets);
      current.cuisines = unionValues(current.cuisines, inferCuisines(mealName));
      current.tags = unionValues(current.tags, inferTags(mealName, meal.type));
    });
  });

  return [...dedup.values()];
}

function buildFoodsFromAllDietsDataset(csvText) {
  const rows = parseCsv(csvText);
  if (!rows.length) return [];

  const dedup = new Map();
  let sequence = 0;

  rows.forEach((row) => {
    const mealName = normalizeText(row.Recipe_name);
    if (!mealName) return;

    const mealType = inferMealTypeFromName(mealName);
    const key = `${mealType}|${mealName.toLowerCase()}`;
    const diets = mapDietsFromDietType(row.Diet_type);
    const planTypes = mapPlanTypesFromDietType(row.Diet_type);
    const cuisines = mapCuisineType(row.Cuisine_type, mealName);

    if (!dedup.has(key)) {
      sequence += 1;
      dedup.set(key, {
        id: `all-${mealType[0].toLowerCase()}-${sequence}`,
        name: mealName,
        mealType,
        diets,
        planTypes,
        cuisines,
        tags: inferTags(mealName, mealType),
        nutrients: estimateAllDietsNutrients(row),
      });
      return;
    }

    const current = dedup.get(key);
    current.diets = unionValues(current.diets, diets);
    current.planTypes = unionValues(current.planTypes, planTypes);
    current.cuisines = unionValues(current.cuisines, cuisines);
    current.tags = unionValues(current.tags, inferTags(mealName, mealType));
  });

  return [...dedup.values()];
}

function parseCsv(csvText) {
  if (!csvText) return [];

  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i += 1) {
    const char = csvText[i];

    if (char === '"') {
      if (inQuotes && csvText[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === "," && !inQuotes) {
      row.push(cell);
      cell = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && csvText[i + 1] === "\n") i += 1;
      row.push(cell);
      cell = "";
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      row = [];
      continue;
    }

    cell += char;
  }

  if (cell.length || row.length) {
    row.push(cell);
    if (row.some((value) => value.trim() !== "")) rows.push(row);
  }

  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((dataRow) => {
    const entry = {};
    headers.forEach((header, idx) => {
      entry[header] = (dataRow[idx] || "").trim();
    });
    return entry;
  });
}

function mapDietsFromPreference(preferenceRaw) {
  const preference = (preferenceRaw || "").toLowerCase();

  if (preference.includes("vegan")) return ["vegan", "vegetarian", "eggetarian", "non-veg"];
  if (preference.includes("vegetarian")) return ["vegetarian", "eggetarian", "non-veg"];
  return ["non-veg"];
}

function mapDietsFromDietType(dietTypeRaw) {
  const dietType = (dietTypeRaw || "").toLowerCase().trim();

  if (dietType === "vegan") return ["vegan", "vegetarian", "eggetarian", "non-veg"];
  if (dietType === "vegetarian") return ["vegetarian", "eggetarian", "non-veg"];
  if (dietType === "keto" || dietType === "paleo" || dietType === "mediterranean" || dietType === "dash") {
    return ["non-veg"];
  }
  return ["non-veg"];
}

function mapPlanTypesFromDietType(dietTypeRaw) {
  const dietType = (dietTypeRaw || "").toLowerCase().trim();
  if (dietType === "keto" || dietType === "paleo" || dietType === "mediterranean" || dietType === "dash" || dietType === "high-protein") {
    return [dietType];
  }
  return ["general"];
}

function mapCuisineType(cuisineRaw, mealName) {
  const cuisine = (cuisineRaw || "").toLowerCase();

  if (cuisine.includes("indian")) return ["indian"];
  if (cuisine.includes("french")) return ["french", "western"];

  const inferred = inferCuisines(mealName);
  if (cuisine.includes("american") || cuisine.includes("italian") || cuisine.includes("mexican") || cuisine.includes("chinese")) {
    return unionValues(["western"], inferred);
  }

  return unionValues(["western"], inferred);
}

function inferCuisines(nameRaw) {
  const name = (nameRaw || "").toLowerCase();
  const indianKeywords = ["dal", "khichdi", "masala", "roti", "curry", "paneer", "chana"];
  const frenchKeywords = ["ratatouille", "nicoise", "gratin", "bouillabaisse", "coq"];

  const cuisines = [];
  if (indianKeywords.some((k) => name.includes(k))) cuisines.push("indian");
  if (frenchKeywords.some((k) => name.includes(k))) cuisines.push("french");
  if (!cuisines.length) cuisines.push("western");
  return cuisines;
}

function inferMealTypeFromName(nameRaw) {
  const name = (nameRaw || "").toLowerCase();

  if (/(breakfast|omelette|omelet|pancake|waffle|toast|oat|granola|smoothie)/.test(name)) return "Breakfast";
  if (/(snack|bar|bites|chips|popcorn|trail mix|cookie|brownie|muffin|wraps)/.test(name)) return "Snack";
  if (/(soup|salad|sandwich|burger|bowl|rice|pasta|curry|stir-fry|stir fry|pho|chili)/.test(name)) return "Lunch";
  return "Dinner";
}

function inferTags(nameRaw, mealType) {
  const name = (nameRaw || "").toLowerCase();
  const tags = [];

  if (/(salmon|tuna|chia|flax|walnut|sardine)/.test(name)) tags.push("omega3-rich", "anti-inflammatory");
  if (/(chicken|turkey|steak|egg|tofu|paneer|lentil|chickpea|protein|yogurt|salad)/.test(name)) tags.push("protein-rich");
  if (/(oat|whole|lentil|chickpea|bean|veggie|vegetable|brown rice|quinoa)/.test(name)) tags.push("high-fiber", "low-glycemic");
  if (mealType === "Snack") tags.push("steady-energy");
  if (/(soup|oatmeal|khichdi|stew)/.test(name)) tags.push("gentle-digestive");

  return tags.length ? [...new Set(tags)] : ["steady-energy"];
}

function estimateMealNutrients(row) {
  const calories = safeNumber(row.Calories || row["Calories (kcal)"] || row["Calories(kcal)"] || row["Energy (kcal)"]);
  const protein = safeNumber(row.Protein) / 4;
  const fiber = safeNumber(row.Fiber) / 4;
  const sugar = safeNumber(row.Sugar) / 4;
  const sodium = safeNumber(row.Sodium) * 10;
  const fat = safeNumber(row.Fat) / 4;
  const carbs = safeNumber(row.Carbohydrates) / 4;

  return {
    calories: calories > 0 ? Math.round(calories / 4) : 0,
    protein: Math.round(protein),
    fiber: Math.round(fiber),
    omega3: Math.max(0, Math.round(fat / 10)),
    sugar: Math.round(sugar),
    sodium: Math.round(sodium),
    iron: 0,
    selenium: 0,
    folate: Math.round(carbs),
  };
}

function estimateAllDietsNutrients(row) {
  const calories = safeNumber(row["Calories(kcal)"] || row["Calories (kcal)"] || row.Calories || row.Energy);
  const protein = scaleMacroToServing(safeNumber(row["Protein(g)"]));
  const carbs = scaleMacroToServing(safeNumber(row["Carbs(g)"]));
  const fat = scaleMacroToServing(safeNumber(row["Fat(g)"]));

  return {
    calories: calories > 0 ? Math.round(calories) : Math.round(protein * 4 + carbs * 4 + fat * 9),
    protein: Math.round(protein),
    fiber: Math.max(1, Math.round(carbs / 8)),
    omega3: Math.max(0, Math.round(fat / 12)),
    sugar: Math.max(1, Math.round(carbs / 10)),
    sodium: 220,
    iron: 0,
    selenium: 0,
    folate: Math.max(0, Math.round(carbs / 2)),
  };
}

function scaleMacroToServing(value) {
  if (value <= 0) return 0;
  if (value > 240) return value / 8;
  if (value > 120) return value / 6;
  if (value > 80) return value / 4;
  return value;
}

function safeNumber(value) {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function clampNumber(value, fallback, min, max) {
  const parsed = Number.parseFloat(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

function createSeededRng(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function pickWithVariety(list, varietyLevel, rngFn) {
  if (!list?.length) return null;
  if (!varietyLevel || varietyLevel <= 0) return list[0];
  const topK = Math.min(list.length, 1 + Math.floor(varietyLevel / 20));
  const rng = rngFn || Math.random;
  const idx = Math.floor(rng() * topK);
  return list[idx];
}

function normalizeText(value) {
  return (value || "").replace(/\s+/g, " ").trim();
}

function unionValues(base, incoming) {
  return [...new Set([...(base || []), ...(incoming || [])])];
}

function mergeConditionRules(conditions) {
  const includeTags = new Set();
  const avoidTags = new Set();
  const targetNutrients = {};
  const restrictNutrients = {};
  const boosterTips = new Set();

  conditions.forEach((condition) => {
    const weight = condition.priority || 5;
    const rules = condition.rules || {};

    (rules.includeTags || []).forEach((tag) => includeTags.add(tag));
    (rules.avoidTags || []).forEach((tag) => avoidTags.add(tag));
    (rules.boosterTips || []).forEach((tip) => boosterTips.add(tip));

    (rules.targetNutrients || []).forEach((n) => {
      targetNutrients[n] = (targetNutrients[n] || 0) + weight;
    });

    (rules.restrictNutrients || []).forEach((n) => {
      restrictNutrients[n] = (restrictNutrients[n] || 0) + weight;
    });
  });

  return {
    includeTags: [...includeTags],
    avoidTags: [...avoidTags],
    targetNutrients,
    restrictNutrients,
    boosterTips: [...boosterTips],
  };
}

function applyGoalRules(mergedRules, goalType) {
  if (!mergedRules) return;
  const include = new Set(mergedRules.includeTags || []);
  const avoid = new Set(mergedRules.avoidTags || []);
  const target = mergedRules.targetNutrients || {};
  const restrict = mergedRules.restrictNutrients || {};

  if (goalType === "weight-loss") {
    include.add("high-fiber");
    include.add("low-glycemic");
    avoid.add("high-sugar");
    target.fiber = (target.fiber || 0) + 6;
    restrict.sugar = (restrict.sugar || 0) + 6;
  }

  if (goalType === "muscle-gain") {
    include.add("protein-rich");
    target.protein = (target.protein || 0) + 8;
    restrict.sugar = (restrict.sugar || 0) + 2;
  }

  mergedRules.includeTags = [...include];
  mergedRules.avoidTags = [...avoid];
  mergedRules.targetNutrients = target;
  mergedRules.restrictNutrients = restrict;
}

function generateWeeklyPlan({ dietType, cuisineType, mergedRules, avoidFoods, profile, varietyLevel = 35, rng }) {
  const usedMealIds = new Set();
  const previousMealKeyByType = new Map();
  const repeatCountByTypeAndMeal = new Map();

  return weekdays.map((day) => {
    const dayPlan = { day, meals: [] };

    mealTypes.forEach((type) => {
      const allCandidates = getDiverseCandidatePool({
        mealType: type,
        dietType,
        cuisineType,
        mergedRules,
        avoidFoods,
      });

      const dedupedCandidates = uniqueFoodsByMealKey(allCandidates);
      const repeatCap = getMealRepeatCap(dedupedCandidates.length);

      const ranked = dedupedCandidates
        .map((food) => ({
          food,
          ...scoreFoodDetailed(food, mergedRules, usedMealIds, profile, {
            mealType: type,
            previousMealKeyByType,
            repeatCountByTypeAndMeal,
            repeatCap,
          }),
        }))
        .sort((a, b) => b.score - a.score);

      if (!ranked.length) {
        dayPlan.meals.push({
          type,
          name: "No safe match. Relax avoid filters or add more foods.",
          score: 0,
          reasons: ["No candidates passed active filters."],
          nutrients: {},
          tags: [],
        });
        return;
      }

      // Strict pick: avoid back-to-back duplicates and cap weekly repeats.
      const strictPool = ranked.filter((entry) => isStrictVarietyFit(entry.food, type, previousMealKeyByType, repeatCountByTypeAndMeal, repeatCap));
      let selected = pickWithVariety(strictPool.length ? strictPool : ranked, varietyLevel, rng);
      // Soft fallback: only avoid back-to-back duplicates.
      if (!selected) {
        const softPool = ranked.filter((entry) => !isConsecutiveRepeat(entry.food, type, previousMealKeyByType));
        selected = pickWithVariety(softPool.length ? softPool : ranked, varietyLevel, rng);
      }
      // Last fallback when options are too limited.
      if (!selected) {
        selected = ranked[0];
      }

      const finalMeal = toDisplayVariant(selected.food, type, dayPlan.meals.length + 1, repeatCap, dayPlan.day);
      usedMealIds.add(selected.food.id);
      const mealKey = toMealKey(finalMeal.name);
      const countKey = `${type}|${mealKey}`;
      repeatCountByTypeAndMeal.set(countKey, (repeatCountByTypeAndMeal.get(countKey) || 0) + 1);
      previousMealKeyByType.set(type, mealKey);

      dayPlan.meals.push({
        type,
        name: finalMeal.name,
        score: selected.score,
        reasons: finalMeal.reasons.length ? [...selected.reasons, ...finalMeal.reasons] : selected.reasons,
        nutrients: selected.food.nutrients || {},
        tags: selected.food.tags || [],
      });
    });

    dayPlan.summary = summarizeDayMacros(dayPlan.meals);
    return dayPlan;
  });
}

function generateMonthlyPlan({ dietType, cuisineType, mergedRules, avoidFoods, profile, varietyLevel = 35, rng, seed }) {
  const baseSeed = Number.isFinite(seed) ? seed : Math.floor((rng ? rng() : Math.random()) * 1e9);
  const weeks = [];

  for (let i = 0; i < 4; i += 1) {
    const weekRng = createSeededRng(baseSeed + (i + 1) * 10007);
    const weekPlan = generateWeeklyPlan({
      dietType,
      cuisineType,
      mergedRules,
      avoidFoods,
      profile,
      varietyLevel,
      rng: weekRng,
    });
    weeks.push({ label: `Week ${i + 1}`, days: weekPlan });
  }

  return weeks;
}

function flattenPlanDays(plan, planDuration) {
  if (planDuration === "monthly") {
    return plan.flatMap((week) => week.days || []);
  }
  return plan;
}

function renderPlanHtml({ plan, planDuration, mergedRules, selectedConditions }) {
  const header = planDuration === "monthly" ? "Monthly Plan (4 weeks)" : "7-Day Meal Plan";
  const includeTags = mergedRules.includeTags.join(", ") || "None";
  const avoidTags = mergedRules.avoidTags.join(", ") || "None";

  if (planDuration === "monthly") {
    return `
      <h3>${header}</h3>
      <p><strong>Active include tags:</strong> ${includeTags}</p>
      <p><strong>Active avoid tags:</strong> ${avoidTags}</p>
      <div class="month-grid">
        ${plan
          .map(
            (week) => `
            <div class="week-block">
              <h4>${week.label}</h4>
              <div class="week-row">
                ${week.days
                  .map((d) => renderDayCard(d, selectedConditions, mergedRules))
                  .join("")}
              </div>
            </div>
          `
          )
          .join("")}
      </div>
    `;
  }

  return `
    <h3>${header}</h3>
    <p><strong>Active include tags:</strong> ${includeTags}</p>
    <p><strong>Active avoid tags:</strong> ${avoidTags}</p>
    <div class="week-grid">
      ${plan.map((d) => renderDayCard(d, selectedConditions, mergedRules)).join("")}
    </div>
  `;
}

function renderDayCard(day, selectedConditions, mergedRules) {
  const summary = day.summary || summarizeDayMacros(day.meals);
  return `
    <article class="day-card">
      <h4>${day.day}</h4>
      <p class="day-macros">Calories ${summary.calories} kcal | Protein ${summary.protein}g | Fiber ${summary.fiber}g | Sugar ${summary.sugar}g</p>
      <ul>
        ${day.meals
          .map((m) => {
            const humanReasons = buildHumanReadableReasons(m, selectedConditions, mergedRules);
            return `<li>
              <strong>${m.type}:</strong> ${m.name}
              <div class="meal-reason-title">Why this meal?</div>
              <ul class="meal-reason-list">${humanReasons.map((reason) => `<li>${reason}</li>`).join("")}</ul>
            </li>`;
          })
          .join("")}
      </ul>
    </article>
  `;
}

function scoreFoodDetailed(food, mergedRules, usedMealIds, profile, varietyState) {
  let score = 0;
  const nutrients = food.nutrients || {};
  const reasons = [];
  let tagMatches = 0;

  mergedRules.includeTags.forEach((tag) => {
    if (food.tags.includes(tag)) {
      tagMatches += 1;
      score += 9;
    }
  });
  if (tagMatches > 0) reasons.push(`${tagMatches} condition-support tags matched`);

  let targetBoost = 0;
  Object.entries(mergedRules.targetNutrients).forEach(([n, w]) => {
    const boost = (nutrients[n] || 0) * w * 0.15;
    targetBoost += boost;
    score += boost;
  });
  if (targetBoost > 0) reasons.push(`Nutrient alignment +${Math.round(targetBoost)}`);

  let restrictPenalty = 0;
  Object.entries(mergedRules.restrictNutrients).forEach(([n, w]) => {
    const penalty = (nutrients[n] || 0) * w * 0.08;
    restrictPenalty += penalty;
    score -= penalty;
  });
  if (restrictPenalty > 0) reasons.push(`Restriction penalty -${Math.round(restrictPenalty)}`);

  if (!usedMealIds.has(food.id)) {
    score += 6;
    reasons.push("Variety bonus");
  }

  if (profile) {
    const bmi = profile.bmi || 0;
    const age = profile.age || 0;
    const gender = profile.gender || "other";

    if (bmi >= 25) {
      if (food.tags.includes("high-fiber") || food.tags.includes("low-glycemic")) {
        score += 10;
        reasons.push("BMI-aware: supports weight-friendly meal pattern");
      }
      score -= (nutrients.sugar || 0) * 0.7;
    } else if (bmi < 18.5) {
      if (food.tags.includes("protein-rich")) {
        score += 10;
        reasons.push("BMI-aware: supports healthy weight gain with protein");
      }
      score += (nutrients.calories || 0) * 0.03;
    }

    if (age >= 50) {
      if (food.tags.includes("high-fiber")) score += 6;
      score -= (nutrients.sodium || 0) * 0.015;
      reasons.push("Age-aware: favors higher fiber and lower sodium");
    }

    if (gender === "female" && (nutrients.iron || 0) >= 3) {
      score += 5;
      reasons.push("Gender-aware: prioritizes iron supportive meals");
    }
  }

  if (varietyState) {
    const { mealType, previousMealKeyByType, repeatCountByTypeAndMeal, repeatCap } = varietyState;
    const mealKey = toMealKey(food.name);
    const countKey = `${mealType}|${mealKey}`;
    const usedCount = repeatCountByTypeAndMeal.get(countKey) || 0;
    const previousKey = previousMealKeyByType.get(mealType);

    if (previousKey === mealKey) {
      score -= 120;
      reasons.push("Consecutive-repeat penalty");
    }

    if (usedCount >= repeatCap) {
      score -= 80;
      reasons.push("Weekly-repeat cap penalty");
    } else if (usedCount > 0) {
      score -= usedCount * 10;
      reasons.push("Repeat penalty");
    }
  }

  return { score, reasons };
}

function isStrictVarietyFit(food, mealType, previousMealKeyByType, repeatCountByTypeAndMeal, repeatCap) {
  if (isConsecutiveRepeat(food, mealType, previousMealKeyByType)) return false;
  const mealKey = toMealKey(food.name);
  const count = repeatCountByTypeAndMeal.get(`${mealType}|${mealKey}`) || 0;
  return count < repeatCap;
}

function isConsecutiveRepeat(food, mealType, previousMealKeyByType) {
  const mealKey = toMealKey(food.name);
  return previousMealKeyByType.get(mealType) === mealKey;
}

function getMealRepeatCap(candidateCount) {
  if (candidateCount >= 7) return 1;
  if (candidateCount >= 3) return 2;
  return 3;
}

function toMealKey(name) {
  return (name || "").toLowerCase().replace(/\s+/g, " ").trim();
}

function getDiverseCandidatePool({ mealType, dietType, cuisineType, mergedRules, avoidFoods }) {
  const byCoreRules = activeFoodsDb.filter((food) => {
    if (food.mealType !== mealType) return false;
    if (!matchesDietType(food, dietType)) return false;
    if (matchesAvoidWords(food.name, avoidFoods)) return false;
    if (hasAny(food.tags, mergedRules.avoidTags)) return false;
    return true;
  });

  let strict = byCoreRules.filter((food) => isCuisineAllowed(food.cuisines, cuisineType));
  let uniqueStrict = uniqueFoodsByMealKey(strict);
  if (uniqueStrict.length >= 3) return strict;

  // Auto-relax cuisine only when options are too few to avoid repetition.
  const relaxed = byCoreRules;
  const uniqueRelaxed = uniqueFoodsByMealKey(relaxed);
  if (uniqueRelaxed.length > uniqueStrict.length) return relaxed;
  return strict;
}

function toDisplayVariant(food, mealType, dayMealCount, repeatCap, dayName) {
  const variantsByType = {
    Breakfast: [
      "with cucumber salad",
      "with flax seed topping",
      "with lemon-ginger water",
      "with sauteed vegetables",
    ],
    Lunch: [
      "with extra leafy greens",
      "with probiotic side",
      "with mixed sprouts side",
      "with roasted vegetable side",
    ],
    Snack: [
      "with hydration booster",
      "with herbal tea",
      "with seed mix topping",
      "with low-sugar fruit side",
    ],
    Dinner: [
      "with steamed vegetables",
      "with light soup side",
      "with anti-inflammatory herbs",
      "with early dinner timing",
    ],
  };

  const suffixes = variantsByType[mealType] || [];
  if (!suffixes.length) return { name: food.name, reasons: [] };

  const mealBaseKey = toMealKey(food.name);
  const isHighRepeatPressure = repeatCap >= 3;
  if (!isHighRepeatPressure) return { name: food.name, reasons: [] };

  const dayIndex = Math.max(0, weekdays.indexOf(dayName));
  const suffix = suffixes[(dayIndex + dayMealCount) % suffixes.length];
  return {
    name: `${food.name} (${suffix})`,
    reasons: ["Varied serving style to reduce monotony when options are limited."],
  };
}

function uniqueFoodsByMealKey(foods) {
  const byKey = new Map();
  foods.forEach((food) => {
    const key = toMealKey(food.name);
    if (!byKey.has(key)) {
      byKey.set(key, food);
      return;
    }

    // Prefer richer nutrient profile for duplicate names.
    const current = byKey.get(key);
    const currentScore = estimateNutrientDensity(current.nutrients || {});
    const nextScore = estimateNutrientDensity(food.nutrients || {});
    if (nextScore > currentScore) {
      byKey.set(key, food);
    }
  });
  return [...byKey.values()];
}

function estimateNutrientDensity(nutrients) {
  return (
    (nutrients.protein || 0) * 1.8 +
    (nutrients.fiber || 0) * 1.5 +
    (nutrients.omega3 || 0) * 2 -
    (nutrients.sugar || 0) * 0.5 -
    (nutrients.sodium || 0) * 0.02
  );
}

function matchesDietType(food, selectedDietType) {
  const specialDiets = new Set(["keto", "paleo", "mediterranean", "dash", "high-protein"]);

  if (selectedDietType === "high-protein") {
    return (food.planTypes || []).includes("high-protein") || (food.tags || []).includes("protein-rich") || (food.nutrients?.protein || 0) >= 18;
  }

  if (specialDiets.has(selectedDietType)) {
    return (food.planTypes || []).includes(selectedDietType);
  }

  return (food.diets || []).includes(selectedDietType);
}

function isCuisineAllowed(cuisines, selected) {
  if (selected === "mix") return cuisines.includes("indian") || cuisines.includes("western");
  return cuisines.includes(selected);
}

function matchesAvoidWords(foodName, avoidWords) {
  const normalized = foodName.toLowerCase();
  return avoidWords.some((word) => normalized.includes(word));
}

function hasAny(tags, blocked) {
  return blocked.some((tag) => tags.includes(tag));
}

function renderPlan({ dietType, cuisineType, calorieTarget = 2000, profile, goalType = "maintain", planDuration = "weekly", varietyLevel = 35, varietySeed: seedValue, selectedConditions, selectedConditionIds = [], mergedRules, avoidFoods = [], plan }) {
  latestPlanPayload = {
    dietType,
    cuisineType,
    calorieTarget,
    profile,
    goalType,
    planDuration,
    varietyLevel,
    varietySeed: seedValue,
    selectedConditionIds,
    mergedRules,
    avoidFoods,
    plan,
  };

  const conditionList = selectedConditions.length
    ? selectedConditions.map((c) => c.name).join(", ")
    : "General Wellness";

  strategyEl.textContent = `Plan style: ${dietType} | ${cuisineType} | goal: ${goalType} | conditions: ${conditionList} | profile: age ${profile?.age ?? "-"}, ${profile?.gender ?? "-"}, BMI ${profile?.bmi?.toFixed?.(1) ?? "-"}`;

  const tips = [...baseTips, ...mergedRules.boosterTips];
  guidesEl.innerHTML = `
    <h3>Daily Guide</h3>
    <ul>${tips.map((tip) => `<li>${tip}</li>`).join("")}</ul>
  `;

  const planDays = flattenPlanDays(plan, planDuration);
  const insights = buildPlanInsights(planDays);
  const overview = buildWeeklyOverview(planDays, mergedRules, calorieTarget);
  const conditionConflicts = detectConditionConflicts(selectedConditionIds, dietType, mergedRules);
  const dietInsights = buildDietInsights(planDays);
  planInsightsEl.innerHTML = `
    <h3>Weekly Nutrition Overview</h3>
    <div class="insight-grid">
      <article class="insight-card"><strong>${overview.avgProtein}g</strong><span>Average protein/day</span></article>
      <article class="insight-card"><strong>${overview.avgFiber}g</strong><span>Average fiber/day</span></article>
      <article class="insight-card"><strong>${overview.avgSugar}g</strong><span>Average sugar/day</span></article>
      <article class="insight-card"><strong>${overview.planCaloriesPerDay} kcal</strong><span>Plan calories/day</span></article>
      <article class="insight-card"><strong>${calorieTarget} kcal</strong><span>Daily calorie target</span></article>
      <article class="insight-card"><strong>${overview.calorieAlignment}%</strong><span>Calorie alignment</span></article>
      <article class="insight-card"><strong>${overview.goalAlignmentScore}%</strong><span>Goal alignment score</span></article>
      <article class="insight-card"><strong>${insights.uniqueMeals}</strong><span>Unique meals in this week</span></article>
    </div>
    ${
      conditionConflicts.length
        ? `
      <div class="warning-panel">
        <h4>Diet Adjustment Applied</h4>
        <ul>${conditionConflicts.map((msg) => `<li>${msg}</li>`).join("")}</ul>
      </div>`
        : ""
    }
    <h3>Diet Insights</h3>
    <ul class="insight-list">${dietInsights.map((line) => `<li>${line}</li>`).join("")}</ul>
  `;

  weeklyPlanEl.innerHTML = renderPlanHtml({
    plan,
    planDuration,
    mergedRules,
    selectedConditions,
  });

  const substitutions = buildSubstitutionSuggestions(avoidFoods, dietType);
  substitutionsEl.innerHTML = `
    <h3>Meal Substitution Engine</h3>
    <p>Alternatives are ranked by protein closeness and nutrition-tag similarity.</p>
    ${
      substitutions.length
        ? `<ul>${substitutions
            .map((item) => `<li><strong>${item.from}</strong> -> ${item.options.join(", ")}</li>`)
            .join("")}</ul>`
        : "<p>No substitutions required from current avoid list.</p>"
    }
  `;

  const groceryItems = generateGroceryList(planDays);
  groceryListEl.innerHTML = `
    <h3>Smart Grocery List</h3>
    <p>Auto-generated from your weekly meals with grouped categories.</p>
    <ul class="grocery-checklist">
      ${groceryItems
        .map(
          (group) => `
          <li class="grocery-group">
            <strong>${group.category}</strong>
            <ul>
              ${group.items.map((item) => `<li><label><input type="checkbox" /> ${item.name} <span>- ${item.count} meals</span></label></li>`).join("")}
            </ul>
          </li>
        `
        )
        .join("")}
    </ul>
  `;

  results.classList.remove("hidden");
  results.scrollIntoView({ behavior: "smooth" });
}

async function saveCurrentPlan() {
  if (!latestPlanPayload) {
    setPlanStatus("Generate a plan before saving.");
    return;
  }

  const snapshot = {
    ...latestPlanPayload,
    savedAt: new Date().toISOString(),
  };

  const accountName = getAccountName();

  if (apiMode && accountName) {
    try {
      await ensureBackendUser(accountName);
      await apiRequest("/api/plans/save", {
        method: "POST",
        body: JSON.stringify({ username: accountName, planPayload: snapshot }),
      });
      setPlanStatus(`Plan saved to account '${accountName}' (${formatDateTime(snapshot.savedAt)}).`);
      refreshPlanHistory();
      return;
    } catch (error) {
      apiMode = false;
    }
  }

  window.localStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(snapshot));
  setPlanStatus(`Plan saved locally (${formatDateTime(snapshot.savedAt)}). Start server to save by account.`);
}

async function loadSavedPlan() {
  const accountName = getAccountName();
  let saved = null;

  if (apiMode && accountName) {
    try {
      const data = await apiRequest(`/api/plans/latest/${encodeURIComponent(accountName)}`);
      saved = data?.planPayload || null;
    } catch (error) {
      apiMode = false;
    }
  }

  if (!saved) {
    const raw = window.localStorage.getItem(PLAN_STORAGE_KEY);
    if (raw) {
      try {
        saved = JSON.parse(raw);
      } catch (error) {
        setPlanStatus("Saved plan is invalid. Clear and save again.");
        return;
      }
    }
  }

  if (!saved) {
    setPlanStatus("No saved plan found for this account or local storage.");
    return;
  }

  const source = apiMode && accountName ? `account '${accountName}'` : "local storage";
  applySavedPlan(saved, source);
}

async function clearSavedPlan() {
  const accountName = getAccountName();

  if (apiMode && accountName) {
    try {
      await apiRequest(`/api/plans/latest/${encodeURIComponent(accountName)}`, { method: "DELETE" });
      window.localStorage.removeItem(PLAN_STORAGE_KEY);
      setPlanStatus(`Saved plan cleared for account '${accountName}'.`);
      refreshPlanHistory();
      return;
    } catch (error) {
      apiMode = false;
    }
  }

  window.localStorage.removeItem(PLAN_STORAGE_KEY);
  setPlanStatus("Local saved plan cleared.");
}

function exportPlanAsPdf() {
  if (!latestPlanPayload) {
    setPlanStatus("Generate or load a plan before export.");
    return;
  }

  window.print();
  setPlanStatus("Export dialog opened. Choose 'Save as PDF'.");
}

function hydrateFormFromSavedPlan(saved) {
  document.getElementById("dietType").value = saved.dietType || "non-veg";
  document.getElementById("cuisineType").value = saved.cuisineType || "mix";
  document.getElementById("calorieTarget").value = saved.calorieTarget || 2000;
  goalTypeEl.value = saved.goalType || "maintain";
  planDurationEl.value = saved.planDuration || "weekly";
  varietyLevelEl.value = saved.varietyLevel ?? 35;
  varietySeed = saved.varietySeed || varietySeed;
  updateVarietyLabel();
  ageInputEl.value = saved.profile?.age || 28;
  genderInputEl.value = saved.profile?.gender || "female";
  weightInputEl.value = saved.profile?.weightKg || 65;
  heightInputEl.value = saved.profile?.heightCm || 165;
  updateBmiField();
  document.getElementById("avoidFoods").value = (saved.avoidFoods || []).join(", ");

  const selected = new Set(saved.selectedConditionIds || []);
  Array.from(conditionsSelect.options).forEach((opt) => {
    opt.selected = selected.has(opt.value);
  });
}

function applySavedPlan(saved, sourceLabel) {
  try {
    hydrateFormFromSavedPlan(saved);

    const selectedConditionIds = saved.selectedConditionIds || [];
    const selectedConditions = window.CONDITIONS_DB.filter((c) => selectedConditionIds.includes(c.id));
    const mergedRules = saved.mergedRules || mergeConditionRules(selectedConditions);

    renderPlan({
      dietType: saved.dietType || "non-veg",
      cuisineType: saved.cuisineType || "mix",
      calorieTarget: saved.calorieTarget || 2000,
      profile: saved.profile || readUserProfile(),
      goalType: saved.goalType || "maintain",
      planDuration: saved.planDuration || "weekly",
      varietyLevel: saved.varietyLevel ?? 35,
      varietySeed: saved.varietySeed || varietySeed,
      selectedConditions,
      selectedConditionIds,
      mergedRules,
      avoidFoods: saved.avoidFoods || [],
      plan: saved.plan || [],
    });

    setPlanStatus(`Loaded plan from ${sourceLabel} (${formatDateTime(saved.savedAt)}).`);
  } catch (error) {
    setPlanStatus("Saved plan is invalid. Clear and save again.");
  }
}

function hydrateAccountName() {
  const cached = window.localStorage.getItem(ACCOUNT_STORAGE_KEY);
  if (cached) accountNameEl.value = cached;
}

function persistAccountName() {
  const accountName = getAccountName();
  if (!accountName) {
    window.localStorage.removeItem(ACCOUNT_STORAGE_KEY);
    return;
  }

  window.localStorage.setItem(ACCOUNT_STORAGE_KEY, accountName);
}

function getAccountName() {
  return (accountNameEl.value || "").trim().toLowerCase().replace(/\s+/g, "-");
}

function onAccountChanged() {
  persistAccountName();
  refreshPlanHistory();
}

async function detectApiMode() {
  try {
    const health = await apiRequest("/api/health");
    apiMode = health?.ok === true;
  } catch (error) {
    apiMode = false;
  }

  if (apiMode) {
    setPlanStatus("Backend connected. Plans will save per account.");
    refreshPlanHistory();
  }
}

async function ensureBackendUser(accountName) {
  await apiRequest("/api/users/ensure", {
    method: "POST",
    body: JSON.stringify({ username: accountName }),
  });
}

async function apiRequest(url, options = {}) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });

  if (!response.ok) {
    throw new Error(`API request failed: ${response.status}`);
  }

  return response.json();
}

async function refreshPlanHistory() {
  const accountName = getAccountName();

  if (!apiMode) {
    planHistoryEl.classList.add("hidden");
    return;
  }

  if (!accountName) {
    planHistoryEl.classList.remove("hidden");
    planHistoryEl.innerHTML = "<h3>Plan History</h3><p>Add an account name to view server-saved plans.</p>";
    return;
  }

  try {
    const data = await apiRequest(`/api/plans/history/${encodeURIComponent(accountName)}?limit=12`);
    renderPlanHistory(data.items || []);
  } catch (error) {
    setPlanStatus("Unable to fetch plan history right now.");
  }
}

function renderPlanHistory(items) {
  planHistoryEl.classList.remove("hidden");

  if (!items.length) {
    planHistoryEl.innerHTML = "<h3>Plan History</h3><p>No server-saved plans for this account yet.</p>";
    return;
  }

  planHistoryEl.innerHTML = `
    <h3>Plan History</h3>
    <ul class="history-list">
      ${items
        .map(
          (item) => `
            <li class="history-item">
              <div>
                <strong>${formatDateTime(item.createdAt)}</strong>
                <div class="history-meta">Diet: ${item.summary?.dietType || "unknown"} | Cuisine: ${item.summary?.cuisineType || "unknown"} | Conditions: ${item.summary?.conditionCount || 0}</div>
              </div>
              <button type="button" class="btn-secondary load-history-btn" data-plan-id="${item.id}">Load</button>
            </li>
          `
        )
        .join("")}
    </ul>
  `;
}

function handleHistoryClick(event) {
  const button = event.target.closest(".load-history-btn");
  if (!button) return;

  const planId = Number.parseInt(button.getAttribute("data-plan-id") || "", 10);
  if (!Number.isInteger(planId) || planId <= 0) return;

  loadPlanById(planId);
}

async function loadPlanById(planId) {
  const accountName = getAccountName();
  if (!apiMode || !accountName) {
    setPlanStatus("Backend account is required to load history.");
    return;
  }

  try {
    const data = await apiRequest(`/api/plans/by-id/${encodeURIComponent(accountName)}/${planId}`);
    applySavedPlan(data.planPayload, `account '${accountName}'`);
  } catch (error) {
    setPlanStatus("Could not load selected historical plan.");
  }
}

function setPlanStatus(message) {
  if (!planStatusEl) return;
  planStatusEl.textContent = message;
}

function formatDateTime(isoDate) {
  if (!isoDate) return "unknown time";
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "unknown time";
  return date.toLocaleString();
}

function resolveMealCalories(meal) {
  const nutrients = meal?.nutrients || {};
  if ((nutrients.calories || 0) > 0) return nutrients.calories;

  const protein = nutrients.protein || 0;
  const sugar = nutrients.sugar || 0;
  const fiber = nutrients.fiber || 0;
  const omega3 = nutrients.omega3 || 0;

  // Fallback estimate when source calories are absent.
  const estimated = protein * 4 + sugar * 4 + fiber * 2 + omega3 * 9 + 220;
  return Math.round(estimated);
}

function summarizeDayMacros(meals) {
  return meals.reduce(
    (acc, meal) => {
      const nutrients = meal.nutrients || {};
      acc.protein += nutrients.protein || 0;
      acc.fiber += nutrients.fiber || 0;
      acc.sugar += nutrients.sugar || 0;
      acc.calories += resolveMealCalories(meal);
      return acc;
    },
    { protein: 0, fiber: 0, sugar: 0, calories: 0 }
  );
}

function buildPlanInsights(plan) {
  const totals = plan.reduce(
    (acc, day) => {
      const summary = day.summary || { protein: 0, fiber: 0, sugar: 0, calories: 0 };
      acc.protein += summary.protein;
      acc.fiber += summary.fiber;
      acc.sugar += summary.sugar;
      acc.calories += summary.calories;
      day.meals.forEach((meal) => acc.mealNames.add(meal.name));
      return acc;
    },
    { protein: 0, fiber: 0, sugar: 0, calories: 0, mealNames: new Set() }
  );

  const days = Math.max(plan.length, 1);
  return {
    avgProtein: Math.round(totals.protein / days),
    avgFiber: Math.round(totals.fiber / days),
    avgSugar: Math.round(totals.sugar / days),
    avgCalories: Math.round(totals.calories / days),
    uniqueMeals: totals.mealNames.size,
  };
}

function buildWeeklyOverview(plan, mergedRules, calorieTarget) {
  const insights = buildPlanInsights(plan);
  const targetNutrients = Object.keys(mergedRules.targetNutrients || {});
  if (!targetNutrients.length) {
    const calorieAlignment = Math.max(0, Math.round(100 - (Math.abs(insights.avgCalories - calorieTarget) / Math.max(calorieTarget, 1)) * 100));
    return {
      ...insights,
      planCaloriesPerDay: insights.avgCalories,
      calorieAlignment,
      goalAlignmentScore: 75,
    };
  }

  const totals = plan.reduce(
    (acc, day) => {
      day.meals.forEach((meal) => {
        const nutrients = meal.nutrients || {};
        targetNutrients.forEach((nutrient) => {
          acc[nutrient] = (acc[nutrient] || 0) + (nutrients[nutrient] || 0);
        });
      });
      return acc;
    },
    {}
  );

  const days = Math.max(plan.length, 1);
  const nutrientGoals = {
    protein: 75,
    fiber: 30,
    omega3: 2,
    iron: 18,
    selenium: 55,
    folate: 300,
  };

  let scoreSum = 0;
  targetNutrients.forEach((nutrient) => {
    const avg = (totals[nutrient] || 0) / days;
    const goal = nutrientGoals[nutrient] || 50;
    scoreSum += Math.min(100, (avg / goal) * 100);
  });

  const alignment = Math.round(scoreSum / targetNutrients.length);
  const calorieAlignment = Math.max(0, Math.round(100 - (Math.abs(insights.avgCalories - calorieTarget) / Math.max(calorieTarget, 1)) * 100));
  return {
    ...insights,
    planCaloriesPerDay: insights.avgCalories,
    calorieAlignment,
    goalAlignmentScore: alignment,
  };
}

function buildDietInsights(plan) {
  const meals = plan.flatMap((day) => day.meals || []);
  const totalMeals = Math.max(meals.length, 1);
  const pct = (count) => Math.round((count / totalMeals) * 100);

  const highFiberMeals = meals.filter((meal) => (meal.tags || []).includes("high-fiber") || (meal.nutrients?.fiber || 0) >= 7).length;
  const lowSodiumMeals = meals.filter((meal) => (meal.nutrients?.sodium || 0) <= 250).length;
  const antiInflammatoryMeals = meals.filter((meal) => (meal.tags || []).includes("anti-inflammatory")).length;
  const proteinRichMeals = meals.filter((meal) => (meal.tags || []).includes("protein-rich") || (meal.nutrients?.protein || 0) >= 18).length;

  return [
    `${pct(highFiberMeals)}% meals are high fiber.`,
    `${pct(lowSodiumMeals)}% meals are sodium-controlled.`,
    `${pct(antiInflammatoryMeals)}% meals are anti-inflammatory.`,
    `${pct(proteinRichMeals)}% meals are protein-supportive.`,
  ];
}

function detectConditionConflicts(selectedConditionIds, dietType, mergedRules) {
  const warnings = [];
  const selected = new Set(selectedConditionIds || []);
  const proteinTargetWeight = mergedRules?.targetNutrients?.protein || 0;

  if (selected.has("ckd-early") && (dietType === "high-protein" || proteinTargetWeight >= 18)) {
    warnings.push("Protein limited due to CKD requirements.");
  }

  if (selected.has("hypertension") && selected.has("heart-failure")) {
    warnings.push("Sodium control tightened because both hypertension and heart-failure are selected.");
  }

  if (selected.has("celiac") && selected.has("ibs")) {
    warnings.push("Gluten-free and gentle-digestive filters were prioritized to reduce GI triggers.");
  }

  return warnings;
}

function buildHumanReadableReasons(meal, selectedConditions, mergedRules) {
  const tags = meal.tags || [];
  const nutrients = meal.nutrients || {};
  const reasons = [];

  const conditionsByNutrient = new Map();
  selectedConditions.forEach((condition) => {
    (condition.rules?.targetNutrients || []).forEach((nutrient) => {
      if (!conditionsByNutrient.has(nutrient)) conditionsByNutrient.set(nutrient, []);
      conditionsByNutrient.get(nutrient).push(condition.name);
    });
  });

  if (tags.includes("protein-rich")) {
    const linked = (conditionsByNutrient.get("protein") || []).slice(0, 2).join(", ");
    const suffix = linked ? ` for ${linked}` : "";
    reasons.push(`Provides quality protein support${suffix}.`);
  }

  if (tags.includes("high-fiber") || (nutrients.fiber || 0) >= 7) {
    const linked = (conditionsByNutrient.get("fiber") || []).slice(0, 2).join(", ");
    const suffix = linked ? ` for ${linked}` : "";
    reasons.push(`High fiber helps satiety and better glucose response${suffix}.`);
  }

  if (tags.includes("low-glycemic")) {
    reasons.push("Includes slower-digesting carbs to reduce glucose spikes.");
  }

  if (tags.includes("omega3-rich") || (nutrients.omega3 || 0) >= 2) {
    reasons.push("Contains omega-3 supportive ingredients for anti-inflammatory balance.");
  }

  if (tags.includes("anti-inflammatory")) {
    reasons.push("Uses anti-inflammatory food patterns useful for recovery and symptom control.");
  }

  if ((nutrients.sugar || 0) <= 5 && Object.keys(mergedRules.restrictNutrients || {}).includes("sugar")) {
    reasons.push("Keeps sugar load lower to match your active restriction goals.");
  }

  if (!reasons.length) {
    reasons.push("Selected due to overall nutrient alignment with your chosen conditions.");
  }

  return reasons.slice(0, 3);
}

function buildSubstitutionSuggestions(avoidFoods, dietType) {
  if (!avoidFoods?.length) return [];

  const allowed = ingredientProfiles.filter((item) => isIngredientAllowedByDiet(item.name, dietType));
  return avoidFoods
    .map((avoidWord) => {
      const source = findIngredientProfile(avoidWord);
      if (!source) return null;

      const options = allowed
        .filter((candidate) => candidate.name !== source.name)
        .map((candidate) => ({
          name: candidate.name,
          score: substitutionScore(source, candidate),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 2)
        .map((x) => x.name);

      if (!options.length) return null;
      return { from: source.name, options };
    })
    .filter(Boolean);
}

function findIngredientProfile(avoidWord) {
  const normalized = (avoidWord || "").toLowerCase();
  return ingredientProfiles.find(
    (profile) => profile.name === normalized || normalized.includes(profile.name) || profile.name.includes(normalized)
  );
}

function substitutionScore(source, candidate) {
  const sourceTags = new Set(source.tags || []);
  const overlap = (candidate.tags || []).filter((tag) => sourceTags.has(tag)).length;
  const proteinGap = Math.abs((source.protein || 0) - (candidate.protein || 0));
  return overlap * 8 - proteinGap * 1.2 + (candidate.tags.includes("protein-rich") ? 4 : 0);
}

function isIngredientAllowedByDiet(ingredientName, dietType) {
  const nonVeg = new Set(["fish", "chicken"]);
  const eggs = new Set(["eggs"]);
  const dairy = new Set(["paneer", "yogurt", "milk"]);

  if (dietType === "vegan") return !nonVeg.has(ingredientName) && !eggs.has(ingredientName) && !dairy.has(ingredientName);
  if (dietType === "vegetarian") return !nonVeg.has(ingredientName) && !eggs.has(ingredientName);
  if (dietType === "eggetarian") return !nonVeg.has(ingredientName);
  return true;
}

function generateGroceryList(plan) {
  const ingredientPatterns = [
    { category: "Vegetables", name: "Leafy Greens", pattern: /spinach|greens|lettuce|salad/ },
    { category: "Vegetables", name: "Mixed Vegetables", pattern: /vegetable|veggie|broccoli|asparagus|zucchini/ },
    { category: "Vegetables", name: "Herbs/Ginger", pattern: /mint|herb|ginger|lemon/ },
    { category: "Grains", name: "Whole Grains", pattern: /oat|quinoa|brown rice|whole wheat|millet|roti/ },
    { category: "Nuts & Seeds", name: "Nuts/Seeds", pattern: /walnut|chia|flax|almond|pumpkin seed|nuts|trail mix/ },
    { category: "Fruits", name: "Fruits", pattern: /fruit|apple|banana|berries|amla|beetroot/ },
    { category: "Protein", name: "Tofu", pattern: /tofu/ },
    { category: "Protein", name: "Eggs", pattern: /egg|omelette|omelet/ },
    { category: "Protein", name: "Chicken", pattern: /chicken/ },
    { category: "Protein", name: "Fish/Salmon", pattern: /fish|salmon|tuna|sardine/ },
    { category: "Protein", name: "Lentils/Dal", pattern: /lentil|dal|masoor|moong/ },
    { category: "Protein", name: "Beans/Chickpeas", pattern: /bean|rajma|chickpea|chana/ },
    { category: "Protein", name: "Paneer", pattern: /paneer/ },
    { category: "Protein", name: "Yogurt/Curd", pattern: /yogurt|raita|curd/ },
    { category: "Pantry", name: "Olive Oil", pattern: /olive oil/ },
  ];

  const tally = new Map();
  plan.forEach((day) => {
    day.meals.forEach((meal) => {
      const name = (meal.name || "").toLowerCase();
      ingredientPatterns.forEach((item) => {
        if (item.pattern.test(name)) {
          const key = `${item.category}|${item.name}`;
          tally.set(key, {
            category: item.category,
            name: item.name,
            count: (tally.get(key)?.count || 0) + 1,
          });
        }
      });
    });
  });

  if (!tally.size) {
    return [
      {
        category: "Essentials",
        items: [{ name: "General fresh produce + protein staples", count: 1 }],
      },
    ];
  }

  const categoryOrder = ["Vegetables", "Grains", "Nuts & Seeds", "Fruits", "Protein", "Pantry", "Essentials"];
  const categoryLabel = {
    Vegetables: "🥦 Vegetables",
    Grains: "🌾 Grains",
    "Nuts & Seeds": "🥜 Nuts & Seeds",
    Fruits: "🍎 Fruits",
    Protein: "🍗 Protein",
    Pantry: "🫒 Pantry",
    Essentials: "🧺 Essentials",
  };

  const grouped = new Map();
  [...tally.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 24)
    .forEach((entry) => {
      if (!grouped.has(entry.category)) grouped.set(entry.category, []);
      grouped.get(entry.category).push({ name: entry.name, count: entry.count });
    });

  return categoryOrder
    .filter((category) => grouped.has(category))
    .map((category) => ({
      category: categoryLabel[category] || category,
      items: grouped.get(category),
    }));
}
