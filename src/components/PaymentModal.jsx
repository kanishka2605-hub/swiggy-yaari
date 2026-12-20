import React, { useState } from "react";
import { PLANS } from "../utils/eligibleOrderRules";
import { postAuthenticated } from "../api";

export default function PaymentModal({
  isOpen,
  onClose,
  planKey = "tiffin",
  planId,
  accessToken,
  onSuccess,
}) {
  const [processing, setProcessing] = useState(false);
  const [paid, setPaid] = useState(false);
  const [error, setError] = useState("");

  if (!isOpen) return null;
  const plan = PLANS[planKey] || PLANS.tiffin;

  const handlePay = async () => {
  if (!accessToken) {
    setError("Sign in and verify your college email first.");
    return;
  }

  setProcessing(true);
  setError("");

  try {
    await postAuthenticated(
      "/demo-subscriptions",
      { planId },
      accessToken
    );

    setPaid(true);
    onSuccess?.(plan);
  } catch (err) {
    setError(err.message || "Could not activate demo subscription.");
  } finally {
    setProcessing(false);
  }
};

  return (
    <div style={styles.backdrop}>
      <div style={styles.modal}>
        {!paid ? (
          <>
            <h2 style={{ marginTop: 0, color: "#25233a" }}>
  Swiggy Yaari — {plan.name}
</h2>
            <p>
              <strong>₹{plan.price}</strong> for {plan.durationMonths}{" "}
              {plan.durationMonths === 1 ? "month" : "months"}
            </p>
            <ul style={{ paddingLeft: "18px", fontSize: "14px" }}>
              <li>{plan.discountPercent}% off on orders above ₹250</li>
              <li>Up to ₹{plan.monthlyCap}/month savings cap</li>
              <li>Free delivery on batched hostel-gate orders</li>
            </ul>
            <div style={styles.actions}>
              {error && <p role="alert" style={{ color: "#b42318" }}>{error}</p>}
              <button onClick={onClose} style={styles.cancelBtn} disabled={processing}>
                Cancel
              </button>
              <button onClick={handlePay} style={styles.payBtn} disabled={processing}>
                {processing ? "Processing..." : `Pay ₹${plan.price}`}
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 style={{ marginTop: 0, color: "#1ba672" }}>Payment Successful!</h2>
            <p>Your <strong>{plan.name}</strong> plan is now active.</p>
            <button
              onClick={() => {
                setPaid(false);
                onClose();
              }}
              style={styles.payBtn}
            >
              Done
            </button>
          </>
        )}
      </div>
    </div>
  );
}

const styles = {
  backdrop: {
    position: "fixed",
    inset: 0,
    backgroundColor: "rgba(0,0,0,0.5)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1000,
  },
  modal: {
    background: "#fff",
    color: "#222",
    padding: "24px",
    borderRadius: "12px",
    width: "340px",
    maxWidth: "90%",
    boxShadow: "0 10px 25px rgba(0,0,0,0.2)",
  },
  actions: {
    display: "flex",
    justifyContent: "flex-end",
    gap: "10px",
    marginTop: "20px",
  },
  cancelBtn: {
  padding: "8px 14px",
  borderRadius: "8px",
  border: "1px solid #ccc",
  background: "#f5f5f5",
  color: "#25233a",
  cursor: "pointer",
},
  payBtn: {
    padding: "8px 16px",
    borderRadius: "8px",
    border: "none",
    background: "#fc8019",
    color: "#fff",
    fontWeight: "bold",
    cursor: "pointer",
  },
};