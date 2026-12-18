import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import {
  getRestaurants,
  getRestaurantMenu,
  getAuthenticated,
  postAuthenticated,
} from "./api";

export default function PartyOrders({ onNavigate }) {
  const [restaurants, setRestaurants] = useState([]);
  const [restaurantId, setRestaurantId] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [party, setParty] = useState(null);
  const [menu, setMenu] = useState([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getRestaurants()
      .then(setRestaurants)
      .catch((error) => setMessage(error.message));
  }, []);

  async function getToken() {
    const { data, error } = await supabase.auth.getSession();

    if (error) throw error;

    if (!data.session) {
      throw new Error("Sign in through Plans first.");
    }

    return data.session.access_token;
  }

  async function loadParty(code, token) {
    const data = await getAuthenticated(
      `/parties/${encodeURIComponent(code)}`,
      token
    );

    setParty(data);

    const items = await getRestaurantMenu(data.restaurantId);
    setMenu(items);
  }

  async function run(action) {
    setBusy(true);
    setMessage("");

    try {
      const token = await getToken();
      await action(token);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  function createParty() {
    if (!restaurantId) {
      setMessage("Choose a restaurant first.");
      return;
    }

    run(async (token) => {
      const result = await postAuthenticated(
        "/parties",
        { restaurantId: Number(restaurantId) },
        token
      );

      await loadParty(result.party.share_code, token);
      setMessage("Group order created.");
    });
  }

  function joinParty() {
    const code = joinCode.trim().toUpperCase();

    if (!code) {
      setMessage("Enter a party code.");
      return;
    }

    run(async (token) => {
      await postAuthenticated(
        `/parties/${encodeURIComponent(code)}/join`,
        {},
        token
      );

      await loadParty(code, token);
      setMessage("Joined the group order.");
    });
  }

  function addItem(itemId) {
    run(async (token) => {
      await postAuthenticated(
        `/parties/${party.shareCode}/items`,
        { menuItemId: itemId, quantity: 1 },
        token
      );

      await loadParty(party.shareCode, token);
      setMessage("Item added to the shared cart.");
    });
  }

  function closeParty() {
    run(async (token) => {
      await postAuthenticated(
        `/parties/${party.shareCode}/close`,
        {},
        token
      );

      await loadParty(party.shareCode, token);
      setMessage("Shared cart closed.");
    });
  }

  return (
    <>
      <section className="page-heading">
        <p className="eyebrow">PARTY MODE</p>
        <h1>Your order, your people</h1>
        <p>Create or join a shared order.</p>
      </section>

      {!party ? (
        <div className="menu-layout">
          <section className="panel verify-form">
            <h2>Create a group order</h2>

            <select
              value={restaurantId}
              onChange={(event) => setRestaurantId(event.target.value)}
            >
              <option value="">Choose a restaurant</option>
              {restaurants.map((restaurant) => (
                <option key={restaurant.id} value={restaurant.id}>
                  {restaurant.name}
                </option>
              ))}
            </select>

            <button
              className="button button-primary"
              onClick={createParty}
              disabled={busy}
            >
              Create party
            </button>
          </section>

          <section className="panel verify-form">
            <h2>Join a group order</h2>

            <input
              placeholder="Enter party code"
              value={joinCode}
              onChange={(event) => setJoinCode(event.target.value)}
            />

            <button
              className="button button-primary"
              onClick={joinParty}
              disabled={busy}
            >
              Join party
            </button>
          </section>
        </div>
      ) : (
        <>
          <section className="party-code">
            <div>
              <p className="eyebrow light-eyebrow">PARTY CODE</p>
              <h2>{party.shareCode}</h2>
            </div>
            <span className="status-pill">
              {party.status.toUpperCase()}
            </span>
          </section>

          <div className="party-layout">
            <section className="panel">
              <h2>Shared cart</h2>

              <button
  className="button button-outline"
  onClick={() => run((token) => loadParty(party.shareCode, token))}
  disabled={busy}
>
  Refresh cart
</button>

              {party.items.length === 0 && <p>No items added yet.</p>}

              {party.items.map((item, index) => (
                <div className="order-row" key={index}>
                  <strong>{item.name}</strong>
                  <span>× {item.quantity}</span>
                  {item.unitPriceRupees != null && (
                    <span>₹{item.unitPriceRupees} each</span>
                  )}
                </div>
              ))}

              {party.subtotalRupees != null && (
                <p>Subtotal ₹{party.subtotalRupees}</p>
              )}

              {party.status === "open" &&
                party.subtotalRupees != null && (
                  <button
                    className="button button-outline"
                    onClick={closeParty}
                    disabled={busy}
                  >
                    Close shared cart
                  </button>
                )}
            </section>

            <section className="panel">
              <h2>Restaurant menu</h2>

              {menu.map((item) => (
                <div className="menu-item" key={item.id}>
                  <span>{item.name} · ₹{item.price_inr}</span>

                  <button
                    className="button button-outline"
                    onClick={() => addItem(item.id)}
                    disabled={busy || party.status !== "open"}
                  >
                    Add +
                  </button>
                </div>
              ))}
            </section>
          </div>
        </>
      )}

      {message && <p role="status">{message}</p>}

      <button
        className="text-link"
        onClick={() => onNavigate("plans")}
      >
        Go to account sign-in →
      </button>
    </>
  );
}