function CheckoutPage({
  cartItems,
  itemCount,
  subtotal,
  deliveryFee,
  total,
  customer,
  onCustomerChange,
  onPlaceOrder,
  onBackToStore,
  loading,
  error,
}) {
  function submitOrder(event) {
    event.preventDefault();
    onPlaceOrder();
  }

  return (
    <section className="checkout-page" aria-labelledby="checkout-title">
      <button className="checkout-back" type="button" onClick={onBackToStore}>← Continue shopping</button>
      <div className="checkout-page-heading">
        <div>
          <p className="eyebrow">ONE LAST THING</p>
          <h1 id="checkout-title">Checkout</h1>
          <p>Your fresh picks are almost at your door.</p>
        </div>
        <div className="checkout-steps" aria-label="Checkout progress">
          <span className="active"><b>1</b> Delivery details</span><i />
          <span><b>2</b> Place order</span>
        </div>
      </div>

      <form className="checkout-layout" onSubmit={submitOrder}>
        <div className="checkout-main">
          <section className="checkout-panel">
            <div className="checkout-panel-heading"><span>01</span><div><h2>Delivery details</h2><p>Where should we bring your order?</p></div></div>
            <div className="checkout-fields">
              <label>
                Full name
                <input required autoComplete="name" maxLength="100" value={customer.name} onChange={(event) => onCustomerChange({ ...customer, name: event.target.value })} placeholder="e.g. Aanya Sharma" />
              </label>
              <label>
                Mobile number
                <input required type="tel" inputMode="numeric" autoComplete="tel" minLength="10" maxLength="15" pattern="[0-9]{10,15}" value={customer.phone} onChange={(event) => onCustomerChange({ ...customer, phone: event.target.value })} placeholder="10-digit mobile number" />
                <small>We’ll use this for delivery updates.</small>
              </label>
              <label className="checkout-address">
                Delivery address
                <textarea required autoComplete="street-address" minLength="5" maxLength="500" rows="3" value={customer.address} onChange={(event) => onCustomerChange({ ...customer, address: event.target.value })} placeholder="Flat / house number, street, area and landmark" />
              </label>
            </div>
          </section>

          <section className="checkout-panel">
            <div className="checkout-panel-heading"><span>02</span><div><h2>Payment method</h2><p>Simple, secure and ready at your door.</p></div></div>
            <div className="payment-option" aria-label="Selected payment method: cash on delivery">
              <span className="payment-cod">COD</span>
              <span><strong>Cash on delivery</strong><small>Pay your delivery partner when your order arrives</small></span>
              <span className="payment-check" aria-hidden="true">✓</span>
            </div>
            <p className="checkout-demo-note">This demo does not collect online payments or charge you now.</p>
          </section>

          {error && <p className="checkout-error" role="alert">{error}</p>}
        </div>

        <aside className="checkout-summary">
          <h2>Order summary <span>{itemCount} items</span></h2>
          <div className="checkout-summary-items">
            {cartItems.map((item) => (
              <div className="checkout-summary-item" key={item.id}>
                <img src={item.image} alt="" />
                <div><strong>{item.name}</strong><small>{item.quantity} × ₹{Number(item.price).toFixed(0)}</small></div>
                <b>₹{Number(item.price * item.quantity).toFixed(0)}</b>
              </div>
            ))}
          </div>
          <div className="checkout-totals">
            <div><span>Item total</span><b>₹{Number(subtotal).toFixed(0)}</b></div>
            <div><span>Delivery fee</span><b>{deliveryFee ? `₹${Number(deliveryFee).toFixed(0)}` : "FREE"}</b></div>
            <div className="checkout-grand-total"><span>To pay on delivery</span><b>₹{Number(total).toFixed(0)}</b></div>
          </div>
          {subtotal < 299 && <p className="checkout-free-delivery">Add ₹{Number(299 - subtotal).toFixed(0)} more to unlock free delivery.</p>}
          <button className="checkout-button" type="submit" disabled={loading || !cartItems.length}>
            {loading ? "Placing your order…" : <>Place order <span>↗</span></>}
          </button>
          <p className="checkout-secure">♡ Your order is confirmed only after you place it.</p>
        </aside>
      </form>
    </section>
  );
}

export default CheckoutPage;
