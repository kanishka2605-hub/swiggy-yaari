const API_BASE_URL = "http://localhost:3001/api";

async function getFromApi(path) {
  const response = await fetch(`${API_BASE_URL}${path}`);
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Could not load data");
  }

  return data;
}

export function getPlans() {
  return getFromApi("/plans");
}

export function getRestaurants() {
  return getFromApi("/restaurants");
}

export function getRestaurantMenu(restaurantId) {
  return getFromApi(`/restaurants/${restaurantId}/menu`);
}
export async function postAuthenticated(path, body, token) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Request failed");
  }

  return data;
}
export async function getAuthenticated(path, token) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Request failed");
  }

  return data;
}