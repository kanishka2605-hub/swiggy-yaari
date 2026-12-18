import React, { useEffect, useState } from "react";
import PaymentModal from "./components/PaymentModal";
import { PLANS, calculateEligibleOrder } from "./utils/eligibleOrderRules";

function App() {
  const [selectedPlan, setSelectedPlan] = useState("tiffin");
  const [activePlan, setActivePlan] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Backend plans state
  const [backendPlans, setBackendPlans] = useState([]);
  const [backendStatus, setBackendStatus] = useState("Connecting to backend...");

  // Test cart controls
  const [subtotal, setSubtotal] = useState(300);
  const [usedDiscount, setUsedDiscount] = useState(0);
  const [isBatched, setIsBatched] = useState(false);
  const [isVerified, setIsVerified] = useState(true);

  useEffect(() => {
    async function fetchPlans() {
      try {
        const res = await fetch("http://localhost:3001/api/plans");
        if (!res.ok) throw new Error("Failed to load plans");
        const data = await res.json();
        setBackendPlans(data);
        setBackendStatus(`Connected to backend (${data.length} plans loaded)`);
      } catch {
        setBackendStatus("Backend offline — using local PLANS fallback");
      }
    }
    fetchPlans();
  }, []);

  const orderResult = calculateEligibleOrder({
    planKey: activePlan || selectedPlan,
    subtotal: Number(subtotal) || 0,
    usedMonthlyDiscount: Number(usedDiscount) || 0,
    isBatchedHostelOrder: isBatched,
    isVerifiedStudent: isVerified,
  });

  return (
    <div style={{ fontFamily: "sans-serif", maxWidth: "600px", margin: "40px auto" }}>
      <h1 style={{ lineHeight: "1.2", fontSize: "32px", marginBottom: "8px" }}>
        Swiggy Yaari – Person 4 Test Bench
      </h1>

      <p style={{ color: "#666", marginBottom: "4px" }}>
        Backend Status: <strong>{backendStatus}</strong>
      </p>
      <p style={{ color: "#666" }}>
        Active Plan:{" "}
        <strong>{activePlan ? PLANS[activePlan].name : "None (previewing selected)"}</strong>
      </p>

      <h2>1. Choose a Plan (Mock Payment)</h2>
      <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginBottom: "20px" }}>
        {Object.entries(PLANS).map(([key, plan]) => (
          <div
            key={key}
            style={{
              border: selectedPlan === key ? "2px solid #fc8019" : "1px solid #ddd",
              borderRadius: "10px",
              padding: "12px",
              flex: "1 1 160px",
            }}
          >
            <h3 style={{ margin: "0 0 6px" }}>{plan.name}</h3>
            <p style={{ margin: "0 0 4px" }}>
              <strong>₹{plan.price}</strong> / {plan.durationMonths || 1} mo
            </p>
            <p style={{ margin: "0 0 10px", fontSize: "13px", color: "#555" }}>
              {plan.discountPercent}% off (&gt;₹250) · Cap ₹{plan.monthlyCap}/mo
            </p>
            <button
              onClick={() => {
                setSelectedPlan(key);
                setIsModalOpen(true);
              }}
              style={{
                background: "#fc8019",
                color: "#fff",
                border: "none",
                borderRadius: "6px",
                padding: "8px 12px",
                cursor: "pointer",
                fontWeight: "bold",
                width: "100%",
              }}
            >
              Buy {plan.name}
            </button>
          </div>
        ))}
      </div>

      <h2>2. Test Eligible-Order Rules</h2>
      <div style={{ display: "grid", gap: "10px", background: "#f9f9f9", padding: "16px", borderRadius: "10px" }}>
        <label>
          Cart Subtotal (₹):{" "}
          <input type="number" value={subtotal} onChange={(e) => setSubtotal(e.target.value)} />
        </label>
        <label>
          Already Used Monthly Discount (₹):{" "}
          <input type="number" value={usedDiscount} onChange={(e) => setUsedDiscount(e.target.value)} />
        </label>
        <label>
          <input type="checkbox" checked={isVerified} onChange={(e) => setIsVerified(e.target.checked)} />
          {" "}Verified College Email
        </label>
        <label>
          <input type="checkbox" checked={isBatched} onChange={(e) => setIsBatched(e.target.checked)} />
          {" "}Batched Hostel-Gate Order (Free Delivery)
        </label>

        <hr style={{ width: "100%", borderColor: "#ddd" }} />
        <div>
          <p style={{ margin: "4px 0" }}><strong>Status:</strong> {orderResult.reason}</p>
          <p style={{ margin: "4px 0" }}>Discount: <strong>-₹{orderResult.discount}</strong></p>
          <p style={{ margin: "4px 0" }}>Delivery Fee: <strong>₹{orderResult.deliveryFee}</strong></p>
          <p style={{ margin: "4px 0", fontSize: "18px" }}>
            Order Total: <strong>₹{orderResult.orderTotal}</strong>
          </p>
        </div>
      </div>

      <PaymentModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        planKey={selectedPlan}
        onSuccess={() => setActivePlan(selectedPlan)}
      />
    </div>
  );
}

export default App;