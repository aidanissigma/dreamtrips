/* ------------------------------------------------------------
   SUPABASE INITIALISATION
------------------------------------------------------------ */
const supabaseUrl = "https://pxxilrujekqybdnhhzfz.supabase.co";
const supabaseKey = "sb_publishable_yT1dr5VbOGvY8QvoDf_OsQ_-OCnR3A4";
const client = window.supabase.createClient(supabaseUrl, supabaseKey);

/* ------------------------------------------------------------
   DOM ELEMENTS
------------------------------------------------------------ */
const destinationList = document.getElementById("destination-list");
const itineraryItemsEl = document.getElementById("itinerary-items");
const savedItinerariesList = document.getElementById("saved-itineraries-list");

const itineraryForm = document.getElementById("itinerary-form");
const itineraryStatus = document.getElementById("itinerary-status");

const totalNightsEl = document.getElementById("total-nights");
const totalCostEl = document.getElementById("total-cost");

const reviewForm = document.getElementById("review-form");
const reviewList = document.getElementById("review-list");
const reviewStatus = document.getElementById("review-status");

/* Filters */
const searchInput = document.getElementById("destination-search");
const regionFilter = document.getElementById("region-filter");
const budgetFilter = document.getElementById("budget-filter");

/* ------------------------------------------------------------
   LOCAL STATE
------------------------------------------------------------ */
let destinations = [];
let itineraryItems = [];

/* ------------------------------------------------------------
   LOAD DESTINATIONS
------------------------------------------------------------ */
async function loadDestinations() {
  const { data, error } = await client
    .from("destinations")
    .select("*")
    .order("name");

  if (error) {
    console.error("❌ Error loading destinations:", error);
    return;
  }

  destinations = data;
  applyFilters();
}

/* ------------------------------------------------------------
   FILTERING
------------------------------------------------------------ */
function applyFilters() {
  const search = searchInput.value.toLowerCase();
  const region = regionFilter.value;
  const budget = budgetFilter.value;

  const filtered = destinations.filter(dest => {
    const matchesSearch =
      dest.name.toLowerCase().includes(search) ||
      dest.description.toLowerCase().includes(search);

    const matchesRegion = region === "" || dest.region === region;
    const matchesBudget = budget === "" || dest.budget_category === budget;

    return matchesSearch && matchesRegion && matchesBudget;
  });

  renderDestinations(filtered);
}

/* ------------------------------------------------------------
   RENDER DESTINATIONS (WITH IMAGES)
------------------------------------------------------------ */
function renderDestinations(list) {
  destinationList.innerHTML = "";

  if (list.length === 0) {
    destinationList.innerHTML = `<p class="muted">No destinations match your filters.</p>`;
    return;
  }

  list.forEach(dest => {
    const card = document.createElement("article");
    card.className = "destination-card";

    card.innerHTML = `
      <div class="destination-image" style="background-image: url('${dest.image_url}');"></div>
      <div class="destination-content">
        <h3>${dest.name}</h3>
        <p>${dest.description}</p>
        <p><strong>From £${dest.price_per_night} per night</strong></p>
        <button class="btn btn-secondary" data-id="${dest.id}">
          Add to itinerary
        </button>
      </div>
    `;

    card.querySelector("button").addEventListener("click", () => {
      addToItinerary(dest);
    });

    destinationList.appendChild(card);
  });
}

/* ------------------------------------------------------------
   ITINERARY FUNCTIONS
------------------------------------------------------------ */
function addToItinerary(dest) {
  const item = {
    id: crypto.randomUUID(),
    destination_id: dest.id,
    name: dest.name,
    nights: 1,
    cost: dest.price_per_night,
    notes: ""
  };

  itineraryItems.push(item);
  renderItinerary();
}

function renderItinerary() {
  itineraryItemsEl.innerHTML = "";

  itineraryItems.forEach(item => {
    const li = document.createElement("li");
    li.className = "itinerary-item";

    li.innerHTML = `
      <h4>${item.name}</h4>

      <label>
        Nights:
        <input type="number" min="1" value="${item.nights}" data-id="${item.id}" class="nights-input">
      </label>

      <label>
        Notes:
        <textarea data-id="${item.id}" class="notes-input">${item.notes}</textarea>
      </label>

      <button class="btn btn-ghost remove-btn" data-id="${item.id}">
        Remove
      </button>
    `;

    li.querySelector(".nights-input").addEventListener("input", e => {
      const id = e.target.dataset.id;
      const item = itineraryItems.find(i => i.id === id);
      item.nights = Number(e.target.value);
      updateTotals();
    });

    li.querySelector(".notes-input").addEventListener("input", e => {
      const id = e.target.dataset.id;
      const item = itineraryItems.find(i => i.id === id);
      item.notes = e.target.value;
    });

    li.querySelector(".remove-btn").addEventListener("click", e => {
      const id = e.target.dataset.id;
      itineraryItems = itineraryItems.filter(i => i.id !== id);
      renderItinerary();
    });

    itineraryItemsEl.appendChild(li);
  });

  updateTotals();
}

function updateTotals() {
  const totalNights = itineraryItems.reduce((sum, i) => sum + i.nights, 0);
  const totalCost = itineraryItems.reduce((sum, i) => sum + i.nights * i.cost, 0);

  totalNightsEl.textContent = totalNights;
  totalCostEl.textContent = `£${totalCost}`;
}

/* ------------------------------------------------------------
   SAVE ITINERARY
------------------------------------------------------------ */
itineraryForm.addEventListener("submit", async e => {
  e.preventDefault();
  itineraryStatus.textContent = "Saving...";

  const formData = new FormData(itineraryForm);

  const itinerary = {
    couple_names: formData.get("couple-names"),
    trip_title: formData.get("trip-title"),
    start_date: formData.get("start-date"),
    end_date: formData.get("end-date"),
    budget: formData.get("budget"),
    special_notes: formData.get("special-notes")
  };

  const { data: saved, error } = await client
    .from("itineraries")
    .insert(itinerary)
    .select()
    .single();

  if (error) {
    console.error("❌ Error saving itinerary:", error);
    itineraryStatus.textContent = "Error saving itinerary.";
    return;
  }

  const itemsToInsert = itineraryItems.map(i => ({
    itinerary_id: saved.id,
    destination_id: i.destination_id,
    custom_destination_name: i.name,
    nights: i.nights,
    notes: i.notes,
    estimated_cost: i.nights * i.cost
  }));

  const { error: itemsError } = await client
    .from("itinerary_items")
    .insert(itemsToInsert);

  if (itemsError) {
    console.error("❌ Error saving items:", itemsError);
    itineraryStatus.textContent = "Itinerary saved, but items failed.";
    return;
  }

  itineraryStatus.textContent = "Itinerary saved!";
  loadSavedItineraries();
});

/* ------------------------------------------------------------
   LOAD SAVED ITINERARIES
------------------------------------------------------------ */
async function loadSavedItineraries() {
  const { data, error } = await client
    .from("itineraries")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("❌ Error loading itineraries:", error);
    return;
  }

  savedItinerariesList.innerHTML = "";

  data.forEach(it => {
    const li = document.createElement("li");
    li.innerHTML = `
      <button class="btn btn-ghost" data-id="${it.id}">
        ${it.trip_title} — ${it.couple_names}
      </button>
    `;

    li.querySelector("button").addEventListener("click", () => {
      loadItinerary(it.id);
    });

    savedItinerariesList.appendChild(li);
  });
}

/* ------------------------------------------------------------
   LOAD A SPECIFIC ITINERARY
------------------------------------------------------------ */
async function loadItinerary(id) {
  const { data: itinerary } = await client
    .from("itineraries")
    .select("*")
    .eq("id", id)
    .single();

  const { data: items } = await client
    .from("itinerary_items")
    .select("*")
    .eq("itinerary_id", id);

  itineraryForm["couple-names"].value = itinerary.couple_names;
  itineraryForm["trip-title"].value = itinerary.trip_title;
  itineraryForm["start-date"].value = itinerary.start_date;
  itineraryForm["end-date"].value = itinerary.end_date;
  itineraryForm["budget"].value = itinerary.budget || "";
  itineraryForm["special-notes"].value = itinerary.special_notes || "";

  itineraryItems = items.map(i => ({
    id: crypto.randomUUID(),
    destination_id: i.destination_id,
    name: i.custom_destination_name,
    nights: i.nights,
    cost: i.estimated_cost / i.nights,
    notes: i.notes
  }));

  renderItinerary();
}

/* ------------------------------------------------------------
   REVIEWS — SAVE TO SUPABASE
------------------------------------------------------------ */
reviewForm.addEventListener("submit", async e => {
  e.preventDefault();

  const formData = new FormData(reviewForm);

  const review = {
    names: formData.get("review-names"),
    destination: formData.get("review-destination"),
    rating: Number(formData.get("review-rating")),
    review_text: formData.get("review-text")
  };

  reviewStatus.textContent = "Saving...";

  const { data, error } = await client
    .from("reviews")
    .insert(review)
    .select()
    .single();

  if (error) {
    console.error("❌ Error saving review:", error);
    reviewStatus.textContent = "Error saving review.";
    return;
  }

  addReviewToPage(data);
  reviewStatus.textContent = "Review submitted!";
  reviewForm.reset();
});

/* ------------------------------------------------------------
   LOAD REVIEWS FROM SUPABASE
------------------------------------------------------------ */
async function loadReviews() {
  const { data, error } = await client
    .from("reviews")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("❌ Error loading reviews:", error);
    return;
  }

  reviewList.innerHTML = "";
  data.forEach(addReviewToPage);
}

function addReviewToPage(r) {
  const li = document.createElement("li");
  li.className = "review-card";

  li.innerHTML = `
    <h3>“${r.review_text.slice(0, 40)}...”</h3>
    <p class="review-meta">
      ${r.names} ·
      ${r.destination} ·
      ${"★".repeat(r.rating)}
    </p>
    <p>${r.review_text}</p>
  `;

  reviewList.prepend(li);
}

/* ------------------------------------------------------------
   FILTER LISTENERS
------------------------------------------------------------ */
searchInput.addEventListener("input", applyFilters);
regionFilter.addEventListener("change", applyFilters);
budgetFilter.addEventListener("change", applyFilters);

/* ------------------------------------------------------------
   INITIAL LOAD
------------------------------------------------------------ */
loadDestinations();
loadSavedItineraries();
loadReviews();

document.getElementById("current-year").textContent = new Date().getFullYear();