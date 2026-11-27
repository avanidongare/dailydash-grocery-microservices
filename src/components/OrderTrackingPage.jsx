import { useEffect, useState } from "react";

const TRACKING_STEPS = [
  { id: "placed", label: "Order placed", detail: "We’ve received your order.", at: 0, icon: "✓" },
  { id: "confirmed", label: "Order confirmed", detail: "The store is getting your items ready.", at: 3, icon: "✓" },
  { id: "packed", label: "Packed with care", detail: "Your groceries are packed and ready.", at: 10, icon: "▣" },
  { id: "out_for_delivery", label: "Out for delivery", detail: "Your delivery partner is on the way.", at: 20, icon: "➜" },
  { id: "delivered", label: "Delivered", detail: "Enjoy your fresh picks!", at: 40, icon: "⌂" },
];
const DELIVERY_DURATION_SECONDS = TRACKING_STEPS[TRACKING_STEPS.length - 1].at;

function OrderTrackingPage({ order, onBackToStore }) {
  const [now, setNow] = useState(Date.now());
  const placedAt = Date.parse(order.created_at || order.placed_at || new Date().toISOString());
  const elapsedSeconds = Math.max(0, Math.floor((now - placedAt) / 1000));
  const currentStepIndex = TRACKING_STEPS.reduce(
    (current, step, index) => (elapsedSeconds >= step.at ? index : current),
    0,
  );
  const currentStep = TRACKING_STEPS[currentStepIndex];
  const secondsRemaining = Math.max(0, DELIVERY_DURATION_SECONDS - elapsedSeconds);
  const delivered = currentStep.id === "delivered";
  const items = order.items || [];

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <section className="tracking-page" aria-labelledby="tracking-title">
      <button className="checkout-back" type="button" onClick={onBackToStore}>← Back to store</button>
      <div className={`tracking-hero ${delivered ? "delivered" : ""}`}>
        <div className="tracking-hero-copy">
          <span className="tracking-live"><i /> {delivered ? "DELIVERY COMPLETE" : "LIVE ORDER UPDATE"}</span>
          <h1 id="tracking-title" aria-live="polite">{delivered ? "Your order has arrived!" : currentStep.label}</h1>
          <p>{delivered ? "We hope you enjoy your fresh picks." : currentStep.detail}</p>
          <div className="tracking-order-ref"><span>ORDER</span><strong>{order.id}</strong></div>
        </div>
        <div className="tracking-eta">
          <span aria-hidden="true">{delivered ? "✓" : "⚡"}</span>
          <small>{delivered ? "Delivered" : "DEMO ETA"}</small>
          <strong>{delivered ? "Enjoy!" : `00:${String(secondsRemaining).padStart(2, "0")}`}</strong>
          {!delivered && <small>accelerated demo</small>}
        </div>
      </div>

      <div className="tracking-layout">
        <section className="tracking-panel tracking-timeline-panel">
          <div className="tracking-panel-heading"><div><p className="eyebrow">YOUR DELIVERY</p><h2>Order progress</h2></div><span className="tracking-demo-badge">DEMO TRACKING</span></div>
          <ol className="tracking-timeline" aria-label="Order delivery progress">
            {TRACKING_STEPS.map((step, index) => {
              const isComplete = index < currentStepIndex;
              const isCurrent = index === currentStepIndex;
              return (
                <li className={`${isComplete ? "complete" : ""} ${isCurrent ? "current" : ""}`} key={step.id} aria-current={isCurrent ? "step" : undefined}>
                  <span className="tracking-dot">{isComplete ? "✓" : step.icon}</span>
                  <span className="tracking-step-copy"><strong>{step.label}</strong><small>{step.detail}</small></span>
                  {isCurrent && <span className="tracking-now">{delivered ? "DONE" : "NOW"}</span>}
                </li>
              );
            })}
          </ol>
          <p className="tracking-disclaimer">Demo only: statuses advance automatically over about 40 seconds. No courier is actually dispatched.</p>
        </section>

        <aside className="tracking-panel tracking-order-panel">
          <p className="eyebrow">ON THE WAY TO</p>
          <h2>{order.customer_name}</h2>
          <p className="tracking-address">{order.address}</p>
          <div className="tracking-order-items">
            <h3>In this order</h3>
            {items.map((item) => (
              <div key={item.product_id || item.id}>
                <span>{item.quantity} × {item.name}</span>
                <b>₹{Number((item.unit_price ?? item.price) * item.quantity).toFixed(0)}</b>
              </div>
            ))}
          </div>
          <div className="tracking-total"><span>Total · cash on delivery</span><strong>₹{Number(order.total || 0).toFixed(0)}</strong></div>
        </aside>
      </div>

      <button className="tracking-shop-button" type="button" onClick={onBackToStore}>Continue shopping <span>↗</span></button>
    </section>
  );
}

export default OrderTrackingPage;
