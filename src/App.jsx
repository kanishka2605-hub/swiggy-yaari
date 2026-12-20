import { useEffect, useState } from "react";
import "./App.css";
import {
  getPlans,
  getRestaurants,
  getRestaurantMenu,
  getAuthenticated,
  postAuthenticated
} from "./api";
import { supabase } from "./supabase";
import StudentVerification from "./StudentVerification";
import PartyOrders from "./PartyOrders";
import PaymentModal from "./components/PaymentModal";
import { PLANS, calculateEligibleOrder } from "./utils/eligibleOrderRules";


const navItems = [
  { id: "home", label: "Explore", icon: "⌂" },
  { id: "party", label: "Group orders", icon: "♧" },
  { id: "plans", label: "Plans", icon: "✦" },
  { id: "booking", label: "Bookings", icon: "▦" },
  { id: "profile", label: "Profile", icon: "○" },
];

function App() {
  const [screen, setScreen] = useState("home");
  const [theme, setTheme] = useState("light");
  const [cart, setCart] = useState([]);
  const [notice, setNotice] = useState("");
  const [selectedRestaurantId, setSelectedRestaurantId] = useState(null);
  const [selectedRestaurantName, setSelectedRestaurantName] = useState("");
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [selectedPlanId, setSelectedPlanId] = useState(null);
const [activePlan, setActivePlan] = useState(null);
const [session, setSession] = useState(null);
const [isStudentVerified, setIsStudentVerified] = useState(false);

useEffect(() => {
  const { data: { subscription } } =
    supabase.auth.onAuthStateChange((_event, currentSession) => {
      setSession(currentSession);
    });

  return () => subscription.unsubscribe();
}, []);

useEffect(() => {
  let cancelled = false;

  if (!session?.access_token) {
    setIsStudentVerified(false);
    return;
  }

  setIsStudentVerified(false);

  getAuthenticated("/me", session.access_token)
    .then((profile) => {
      if (!cancelled) {
        setIsStudentVerified(profile.is_student_verified === true);
      }
    })
    .catch(() => {
      if (!cancelled) setIsStudentVerified(false);
    });

  return () => {
    cancelled = true;
  };
}, [session?.access_token]);

  function addToCart(item) {
  setCart((current) => {
    const existing = current.find((cartItem) => cartItem.id === item.id);

    if (existing) {
      return current.map((cartItem) =>
        cartItem.id === item.id
          ? { ...cartItem, quantity: cartItem.quantity + 1 }
          : cartItem
      );
    }

    return [...current, { ...item, quantity: 1 }];
  });
}

function changeCartQuantity(itemId, change) {
  setCart((current) =>
    current
      .map((item) =>
        item.id === itemId
          ? { ...item, quantity: item.quantity + change }
          : item
      )
      .filter((item) => item.quantity > 0)
  );
}

  function showMessage(message) {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 2500);
  }

  return (
    <div className={`app ${theme}`}>
      <header className="topbar">
        <button className="brand" onClick={() => setScreen("home")}>
          <span className="brand-mark">Y</span>
          <span>
            swiggy<span className="brand-accent">yaari</span>
          </span>
        </button>

        <nav className="desktop-nav" aria-label="Main navigation">
          {navItems.slice(0, 4).map((item) => (
            <button
              key={item.id}
              className={screen === item.id ? "nav-link active" : "nav-link"}
              onClick={() => setScreen(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="header-actions">
          <button
            className="theme-toggle"
            onClick={() => setTheme(theme === "light" ? "dark" : "light")}
            aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
          >
            <span>{theme === "light" ? "☾" : "☀"}</span>
            <span className="toggle-label">
              {theme === "light" ? "Dark mode" : "Light mode"}
            </span>
          </button>
          <button className="profile-pill" onClick={() => setScreen("profile")}>
            <span className="avatar">K</span>
            <span className="profile-greeting">Hi, Kanishka</span>
          </button>
        </div>
      </header>

      <main className="page">
        {screen === "home" && (
         <HomeScreen
  onNavigate={setScreen}
  onRestaurant={(id, name) => {
    setSelectedRestaurantId(id);
    setSelectedRestaurantName(name);
    setScreen("menu");
  }}
/>
        )}
        {screen === "plans" && (
          <PlansScreen
  onChoose={(plan, id) => {
    setSelectedPlan(plan);
    setSelectedPlanId(id);
  }}
  activePlan={activePlan}
/>
        )}
        {screen === "menu" && (
          <MenuScreen
  restaurantId={selectedRestaurantId}
  restaurantName={selectedRestaurantName}
  cart={cart}
  onAdd={addToCart}
  onNavigate={setScreen}
/>
        )}
        {screen === "party" && (
  <PartyOrders onNavigate={setScreen} />
)}
        {screen === "booking" && (
          <BookingScreen onMessage={showMessage} />
        )}
        {screen === "profile" && <ProfileScreen onNavigate={setScreen} />}
        {screen === "cart" && (
  <CartScreen
    cart={cart}
    onBack={() => setScreen("menu")}
    onChangeQuantity={changeCartQuantity}
    onCheckout={() => setScreen("checkout")}
  />
)}
    {screen === "checkout" && (
  <CheckoutScreen
  onChangeQuantity={changeCartQuantity}
  cart={cart}
  accessToken={session?.access_token}
  onBack={() => setScreen("cart")}
  onOrderPlaced={() => setCart([])}
/>
)}
      </main>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        {navItems.map((item) => (
          <button
            key={item.id}
            className={screen === item.id ? "mobile-nav-item active" : "mobile-nav-item"}
            onClick={() => setScreen(item.id)}
          >
            <span>{item.icon}</span>
            <small>{item.label}</small>
          </button>
        ))}
      </nav>

      {notice && <div className="toast">{notice}</div>}

{selectedPlan && (
  <PaymentModal
  key={selectedPlan}
  isOpen={true}
  planKey={selectedPlan}
  planId={selectedPlanId}
  accessToken={session?.access_token}
  onClose={() => setSelectedPlan(null)}
  onSuccess={() => setActivePlan(selectedPlan)}
/>
)}
    </div>
  );
}

function HomeScreen({ onNavigate, onRestaurant }) {
  const [restaurants, setRestaurants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    getRestaurants()
      .then(setRestaurants)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <section className="welcome">
        <div>
          <p className="eyebrow">YOUR CAMPUS FOOD CLUB</p>
          <h1>
            Good food is better
            <span> with your yaari.</span>
          </h1>
          <p className="welcome-copy">
            Find a favourite nearby or get your friends together for a shared order.
          </p>
        </div>
        <div className="welcome-art" aria-hidden="true">🍟</div>
      </section>

      <section className="action-grid">
        <article className="group-banner">
          <div className="action-icon">👯</div>
          <div>
            <p className="eyebrow light-eyebrow">FOOD IS MORE FUN TOGETHER</p>
            <h2>Ordering with your gang?</h2>
            <p>Start a group order and let everyone add their favourites.</p>
            <button className="button button-white" onClick={() => onNavigate("party")}>
              Start a group order <span>→</span>
            </button>
          </div>
          <span className="sparkle">✦</span>
        </article>

        <article className="premium-banner">
          <span className="premium-badge">✦ YAARI PREMIUM</span>
          <h2>Your student perks, all in one place.</h2>
          <p>Check out your plan and member benefits.</p>
          <button className="text-link lime-link" onClick={() => onNavigate("plans")}>
            View plans <span>→</span>
          </button>
        </article>
      </section>

      <section className="section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">GOOD FOOD AROUND YOU</p>
            <h2>Pick your next favourite</h2>
          </div>
        </div>

        {loading && <p className="muted">Loading restaurants…</p>}
        {error && <p className="error-message">Could not load restaurants: {error}</p>}
        {!loading && !error && restaurants.length === 0 && (
          <p className="muted">No restaurants found yet.</p>
        )}

        <div className="restaurant-grid">
          {restaurants.map((restaurant, index) => (
            <button
              className="restaurant-card"
              key={restaurant.id}
              onClick={() => onRestaurant(restaurant.id, restaurant.name)}
            >
              <div className={`restaurant-art ${["peach", "lavender", "mint"][index % 3]}`}>
                <span className="restaurant-emoji">🍽️</span>
                <span className="restaurant-tag">
                  {restaurant.student_pick ? "Student pick" : "Jaipur restaurant"}
                </span>
              </div>
              <div className="restaurant-info">
                <h3>{restaurant.name}</h3>
                <p>{restaurant.cuisine || "Local restaurant"}</p>
                <small>
                  {restaurant.distance_km != null
                    ? `${restaurant.distance_km} km away`
                    : restaurant.address || "Jaipur"}
                </small>
              </div>
            </button>
          ))}
        </div>
      </section>
    </>
  );
}

function PlansScreen({ onChoose, activePlan }) {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

async function sendVerificationLink(event) {
  event.preventDefault();
  setSendingLink(true);
  setVerifyMessage("");

  try {
    const { error } = await supabase.auth.signInWithOtp({
      email: verifyEmail.trim().toLowerCase(),
      options: {
        emailRedirectTo: window.location.origin,
      },
    });

    if (error) {
      setVerifyMessage(error.message);
    } else {
      setVerifyMessage("Check your college inbox for the sign-in link.");
    }
  } catch {
    setVerifyMessage("Could not send the link. Please try again.");
  } finally {
    setSendingLink(false);
  }
}

  useEffect(() => {
    getPlans()
      .then(setPlans)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <PageHeading
        eyebrow="STUDENT MEMBERSHIP"
        title="Pick a plan that fits your yaari"
        text="Student deals, local favourites, and more time to enjoy together."
      />

      {loading && <p className="muted">Loading plans…</p>}
      {error && <p className="error-message">Could not load plans: {error}</p>}

      {!loading && !error && (
        <section className="plan-grid">
          {plans.map((plan) => {
            const popular = plan.name.toLowerCase() === "thali";
            const duration =
              plan.duration_months === 1
                ? "1 month"
                : `${plan.duration_months} months`;

            return (
              <article
                className={`plan-card ${popular ? "popular-plan" : ""}`}
                key={plan.id}
              >
                {popular && <span className="popular-badge">MOST POPULAR</span>}
                <p className="eyebrow">{plan.name.toUpperCase()}</p>
                <h2>₹{plan.price_inr}</h2>
                <p className="muted">for {duration}</p>
                <div className="divider" />
                <ul className="benefit-list">
                  <li>{plan.discount_percent}% off eligible orders</li>
                  <li>₹{plan.min_order_inr} minimum order</li>
                  <li>₹{plan.monthly_discount_cap_inr} monthly discount cap</li>
                  <li>Student plan benefits</li>
                </ul>
                <button
  className="button button-primary"
  onClick={() => onChoose(plan.name.toLowerCase(), plan.id)}
>
  Choose {plan.name}
</button>
              </article>
            );
          })}
        </section>
      )}
      {activePlan && (
  <div className="student-note">
    <strong>Active plan — {PLANS[activePlan]?.name}</strong>
  </div>
)}

      <div className="student-note">
  <div>
    <p className="eyebrow">STUDENT ACCOUNT</p>
    <strong>
      Verify your college email to activate student-only benefits.
    </strong>
  </div>

  <StudentVerification />
</div>
    </>
  );
}

function MenuScreen({
  restaurantId,
  restaurantName,
  cart,
  onAdd,
  onNavigate,
}) {
  const [menuItems, setMenuItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!restaurantId) {
      setLoading(false);
      return;
    }

    getRestaurantMenu(restaurantId)
      .then(setMenuItems)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [restaurantId]);

  const itemCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <>
      <button className="back-link" onClick={() => onNavigate("home")}>
        ← Back to restaurants
      </button>

      <section className="restaurant-hero">
        <div>
          <span className="restaurant-tag">RESTAURANT MENU</span>
          <h1>{restaurantName || "Restaurant"}</h1>
          <p>Menu items from this restaurant</p>
        </div>
        <div className="hero-food">🍽️</div>
      </section>

      <div className="menu-layout">
        <section>
          <h2>Menu</h2>
          <p className="muted">Items currently available</p>

          {loading && <p className="muted">Loading menu…</p>}
          {error && (
            <p className="error-message">Could not load menu: {error}</p>
          )}
          {!loading && !error && menuItems.length === 0 && (
            <p className="muted">No menu items found for this restaurant.</p>
          )}

          <div className="menu-items">
            {menuItems.map((item) => (
              <article className="menu-item" key={item.id}>
                <div>
                  <h3>{item.name}</h3>
                  <p>
                    {item.category || "Menu item"}
                    {item.is_veg ? " · Vegetarian" : ""}
                  </p>
                  <strong>₹{item.price_inr}</strong>
                </div>
                <button
                  className="button button-outline"
                  onClick={() => onAdd(item)}
                >
                  Add +
                </button>
              </article>
            ))}
          </div>
        </section>

        <aside className="cart-panel">
          <p className="eyebrow lime-eyebrow">YOUR CART</p>
          <h3>
            {itemCount
              ? `${itemCount} item${itemCount > 1 ? "s" : ""} added`
              : "Your items will appear here"}
          </h3>
          <p>
            {itemCount
              ? "Your cart is ready to review."
              : "Add a menu item to start your order."}
          </p>
          <button
            className="button button-lime"
            onClick={() => onNavigate("cart")}
          >
            Continue <span>→</span>
          </button>
        </aside>
      </div>
    </>
  );
}

function CartScreen({ cart, onBack, onChangeQuantity, onCheckout }) {
  const subtotal = cart.reduce(
    (sum, item) => sum + item.price_inr * item.quantity,
    0
  );

  return (
    <>
      <button className="back-link" onClick={onBack}>
        ← Back to menu
      </button>

      <PageHeading
        eyebrow="YOUR ORDER"
        title="Your cart"
        text="Review the items you’ve added."
      />

      {cart.length === 0 ? (
        <section className="panel">
          <h2>Your cart is empty</h2>
          <button className="button button-outline" onClick={onBack}>
            Back to menu
          </button>
        </section>
      ) : (
        <div className="menu-layout">
          <section className="panel">
            {cart.map((item) => (
  <div className="cart-item-row" key={item.id}>
    <div className="cart-item-info">
      <strong>{item.name}</strong>
      <small>₹{item.price_inr} each</small>
    </div>

    <div className="quantity-control">
      <button
        type="button"
        onClick={() => onChangeQuantity(item.id, -1)}
      >
        −
      </button>

      <span>{item.quantity}</span>

      <button
        type="button"
        onClick={() => onChangeQuantity(item.id, 1)}
      >
        +
      </button>
    </div>

    <strong>₹{item.price_inr * item.quantity}</strong>
  </div>
))}
          </section>

          <aside className="host-panel booking-summary">
            <p className="eyebrow lime-eyebrow">BILL SUMMARY</p>
            <h2>Order total</h2>
            <div className="subtotal-row">
              <span>Subtotal</span>
              <strong>₹{subtotal}</strong>
            </div>
            <small>Eligible benefits are handled at checkout.</small>
            <button className="button button-lime" onClick={onCheckout}>
              Continue to checkout →
            </button>
          </aside>
        </div>
      )}
    </>
  );
}

function CheckoutScreen({
  cart,
  onBack,
  accessToken,
  onChangeQuantity,
  onOrderPlaced,
}) {
  const [context, setContext] = useState(null);
const [contextError, setContextError] = useState("");
const [quote, setQuote] = useState(null);
const [quoteError, setQuoteError] = useState("");
const [placing, setPlacing] = useState(false);
const [order, setOrder] = useState(null);
const [orderError, setOrderError] = useState("");

async function placeDemoOrder() {
  if (!accessToken || !quote || placing) return;

  setPlacing(true);
  setOrderError("");

  try {
    const result = await postAuthenticated(
      "/demo-orders",
      {
        items: cart.map((item) => ({
          id: item.id,
          quantity: item.quantity,
        })),
      },
      accessToken
    );

    setOrder(result);
    onOrderPlaced();
  } catch (error) {
    setOrderError(
      error.message || "Could not confirm order. Check before retrying."
    );
  } finally {
    setPlacing(false);
  }
}

useEffect(() => {
  let cancelled = false;

  setContext(null);
  setContextError("");

  if (!accessToken) return;

  getAuthenticated("/checkout-context", accessToken)
    .then((data) => {
      if (!cancelled) setContext(data);
    })
    .catch(() => {
      if (!cancelled) {
        setContextError("Could not load membership details.");
      }
    });

  return () => {
    cancelled = true;
  };
}, [accessToken]);

useEffect(() => {
  let cancelled = false;

  setQuote(null);
  setQuoteError("");

  if (!accessToken || cart.length === 0) return;

  postAuthenticated(
    "/checkout-quote",
    {
      items: cart.map((item) => ({
        id: item.id,
        quantity: item.quantity,
      })),
    },
    accessToken
  )
    .then((data) => {
      if (!cancelled) setQuote(data);
    })
    .catch((error) => {
      if (!cancelled) {
        setQuoteError(error.message || "Could not calculate discount.");
      }
    });

  return () => {
    cancelled = true;
  };
}, [cart, accessToken]);

  const subtotal = cart.reduce(
    (sum, item) => sum + item.price_inr * item.quantity,
    0
  );

  if (order) {
  return (
    <section className="panel">
      <h2>Demo order placed!</h2>
      <p>Order ID — {order.orderId}</p>
      <p>Discount — ₹{order.discount}</p>
      <p>Order total — ₹{order.total}</p>
      <button className="button button-primary" onClick={onBack}>
        Back to cart
      </button>
    </section>
  );
}


  return (
    <>
      <button className="back-link" onClick={onBack}>
        ← Back to cart
      </button>

      <PageHeading
        eyebrow="ORDER REVIEW"
        title="Review your order"
        text="Check your items and subtotal before continuing."
      />

      <div className="menu-layout">
        <section className="panel">
          {cart.map((item) => (
            <div className="cart-item-row" key={item.id}>
              <div className="cart-item-info">
                <strong>{item.name}</strong>
                <small>
                  ₹{item.price_inr} each · Quantity: {item.quantity}
                </small>
              </div>
              <strong>₹{item.price_inr * item.quantity}</strong>
            </div>
          ))}
        </section>

        <aside className="host-panel booking-summary">
  <p className="eyebrow lime-eyebrow">ORDER SUMMARY</p>
  <h2>Review total</h2>

  <div className="subtotal-row">
    <span>Subtotal</span>
    <strong>₹{subtotal}</strong>
  </div>

  {context && (
    <div>
      <p>Student verified — {context.isStudentVerified ? "Yes" : "No"}</p>
      <p>Active plan — {context.activePlan?.plan_name || "No active plan"}</p>
      <p>Monthly savings used — ₹{context.usedMonthlyDiscount}</p>
    </div>
  )}

  {!accessToken && <p>Sign in to check your benefits.</p>}
  {contextError && <p>{contextError}</p>}
  {quoteError && <p role="alert">{quoteError}</p>}

  {quote && (
    <>
      <div className="subtotal-row">
        <span>Student discount</span>
        <strong>−₹{quote.discount}</strong>
      </div>

      <div className="subtotal-row">
        <span>Delivery</span>
        <strong>₹35</strong>
      </div>

      <div className="subtotal-row">
        <span>Estimated total</span>
        <strong>₹{quote.estimatedTotal + 35}</strong>
      </div>
    </>
  )}

  {orderError && <p role="alert">{orderError}</p>}

  <button
    type="button"
    className="button button-lime"
    disabled={!accessToken || !quote || placing}
    onClick={placeDemoOrder}
  >
    {placing ? "Placing order…" : "Place demo order"}
  </button>
</aside>
      </div>
    </>
  );
}


function PartyScreen({ onMessage }) {
  return (
    <>
      <PageHeading
        eyebrow="PARTY MODE"
        title="Your order, your people"
        text="Everyone can add their favourites. The host checks the shared cart."
      />

      <section className="party-code">
        <div>
          <p className="eyebrow light-eyebrow">PARTY CODE</p>
          <h2>YAARI42</h2>
          <p>Share this code with your friends to invite them.</p>
        </div>
        <span className="status-pill">OPEN</span>
        <button
          className="button button-white"
          onClick={() => onMessage("Invite code copied in this preview")}
        >
          Copy invite code
        </button>
      </section>

      <div className="party-layout">
        <section className="panel">
          <h2>Shared order</h2>
          <p className="muted">The Campus Cafe</p>
          <OrderRow name="Veg Sandwich" addedBy="Kanishka" quantity="2" />
          <OrderRow name="Masala Chai" addedBy="Aarav" quantity="1" />
          <OrderRow name="Paneer Wrap" addedBy="Mira" quantity="1" />
        </section>

        <aside className="host-panel">
          <p className="eyebrow lime-eyebrow">YOUR GANG</p>
          <h3>3 members joined</h3>
          <MemberRow initial="K" name="Kanishka (host)" />
          <MemberRow initial="A" name="Aarav" />
          <MemberRow initial="M" name="Mira" />
          <div className="divider dark-divider" />
          <small>HOST VIEW · prices visible to you</small>
          <div className="subtotal-row">
            <span>Subtotal</span>
            <strong>₹310</strong>
          </div>
          <button className="button button-lime" onClick={() => onMessage("Shared cart closed in this preview")}>
            Close shared cart
          </button>
          <small>Order placement and payment happen next.</small>
        </aside>
      </div>
    </>
  );
}

function OrderRow({ name, addedBy, quantity }) {
  return (
    <div className="order-row">
      <span className="food-thumb">🍽️</span>
      <div>
        <strong>{name}</strong>
        <small>Added by {addedBy}</small>
      </div>
      <span className="quantity">× {quantity}</span>
    </div>
  );
}

function MemberRow({ initial, name }) {
  return (
    <div className="member-row">
      <span className="avatar">{initial}</span>
      <span>{name}</span>
    </div>
  );
}

function BookingScreen({ onMessage }) {
  return (
    <>
      <PageHeading
        eyebrow="DINING WITH YAARI"
        title="Book a table nearby"
        text="Pick a restaurant, choose your time, and make it a plan with friends."
      />

      <div className="booking-layout">
        <section className="panel booking-form">
          <label>
            Choose a restaurant
            <select defaultValue="">
              <option value="" disabled>Search Jaipur restaurants...</option>
              <option>The Campus Cafe</option>
              <option>Jaipur Thali House</option>
              <option>Nukkad Rolls</option>
            </select>
          </label>

          <div>
            <h3>Select a date</h3>
            <div className="date-row">
              {["18 Today", "19 Fri", "20 Sat", "21 Sun", "22 Mon"].map((date, i) => (
                <button className={i === 2 ? "date-option selected" : "date-option"} key={date}>
                  <strong>{date.split(" ")[0]}</strong>
                  <small>{date.split(" ")[1]}</small>
                </button>
              ))}
            </div>
          </div>

          <div>
            <h3>Choose a time</h3>
            <div className="chips">
              {["7:00 PM", "7:30 PM", "8:00 PM", "8:30 PM", "9:00 PM"].map((time, i) => (
                <button className={i === 1 ? "chip selected" : "chip"} key={time}>
                  {time}
                </button>
              ))}
            </div>
          </div>

          <label className="guest-select">
            Number of guests
            <select defaultValue="2">
              <option value="1">1 guest</option>
              <option value="2">2 guests</option>
              <option value="3">3 guests</option>
              <option value="4">4 guests</option>
              <option value="5">5 guests</option>
            </select>
          </label>
        </section>

        <aside className="host-panel booking-summary">
          <p className="eyebrow lime-eyebrow">BOOKING SUMMARY</p>
          <h2>Your table plan</h2>
          <p className="summary-label">Restaurant</p>
          <strong>Choose a Jaipur restaurant</strong>
          <div className="divider dark-divider" />
          <p className="summary-label">Date</p>
          <strong>Saturday, Dec 20</strong>
          <p className="summary-label">Time and guests</p>
          <strong>7:30 PM · 2 guests</strong>
          <button className="button button-lime" onClick={() => onMessage("Booking request preview")}>
            Request booking
          </button>
          <small>Your booking status will appear here.</small>
        </aside>
      </div>
    </>
  );
}

function ProfileScreen({ onNavigate }) {
  return (
    <>
      <PageHeading
        eyebrow="YOUR YAARI ACCOUNT"
        title="A little more about you"
        text="Manage your student profile, membership, and points."
      />

      <section className="profile-hero">
        <span className="large-avatar">K</span>
        <div>
          <h2>Kanishka Goyal</h2>
          <p>Student account</p>
          <span className="verified-badge">VERIFIED STUDENT</span>
        </div>
        <button className="text-link lime-link">Edit profile →</button>
      </section>

      <section className="profile-cards">
        <article className="membership-card">
          <p className="eyebrow light-eyebrow">YOUR MEMBERSHIP</p>
          <h2>Tiffin</h2>
          <p>Active until Jan 18, 2027</p>
          <button className="text-link lime-link" onClick={() => onNavigate("plans")}>
            Manage plan →
          </button>
        </article>

        <article className="points-card">
          <p className="eyebrow">YAARI POINTS</p>
          <h2>240</h2>
          <p>Points to use on your next reward</p>
          <button className="button button-outline">Explore rewards →</button>
        </article>
      </section>

      <section className="section">
        <p className="eyebrow">RECENT ACTIVITY</p>
        <h2>Your recent orders</h2>
        <div className="activity-row">
          <span className="food-thumb">🥪</span>
          <div><strong>The Campus Cafe</strong><small>Veg Sandwich · ₹90</small></div>
          <span className="delivered">Delivered</span>
        </div>
        <div className="activity-row">
          <span className="food-thumb">🌯</span>
          <div><strong>Nukkad Rolls</strong><small>Veg Roll · ₹90</small></div>
          <span className="delivered">Delivered</span>
        </div>
      </section>
    </>
  );
}

function PageHeading({ eyebrow, title, text }) {
  return (
    <section className="page-heading">
      <p className="eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      <p>{text}</p>
    </section>
  );
}

export default App;