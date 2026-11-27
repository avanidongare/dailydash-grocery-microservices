import { useEffect, useRef, useState } from "react";

const QUICK_PROMPTS = ["Find fresh fruit", "Suggest an easy recipe", "Show my cart"];
const INGREDIENT_ALIASES = {
  eggs: ["egg", "eggs"],
  banana: ["banana", "bananas"],
  avocado: ["avocado", "avocados"],
  tomato: ["tomato", "tomatoes"],
  cucumber: ["cucumber", "cucumbers"],
  yogurt: ["yogurt", "greek yogurt"],
};
const RECIPES = [
  {
    id: "banana-smoothie",
    name: "Banana breakfast smoothie",
    minutes: 5,
    ingredients: ["banana", "milk", "yogurt"],
    minimumMatches: 1,
    directions: "Blend banana, milk and yogurt until smooth. Add a little honey or ice if you have it.",
  },
  {
    id: "french-toast",
    name: "Easy French toast",
    minutes: 10,
    ingredients: ["bread", "eggs", "milk"],
    minimumMatches: 2,
    directions: "Whisk egg with a splash of milk. Dip bread in the mixture and pan-fry until golden on both sides.",
  },
  {
    id: "avocado-toast",
    name: "Quick avocado toast",
    minutes: 5,
    ingredients: ["avocado", "bread"],
    minimumMatches: 1,
    directions: "Toast bread, mash avocado with a pinch of salt, then spread it generously over the toast.",
  },
  {
    id: "tomato-cucumber-salad",
    name: "Fresh tomato & cucumber salad",
    minutes: 5,
    ingredients: ["tomato", "cucumber"],
    minimumMatches: 1,
    directions: "Chop the tomato and cucumber. Toss with salt, pepper and a squeeze of lemon if you have some.",
  },
  {
    id: "spinach-omelette",
    name: "Tomato & spinach omelette",
    minutes: 10,
    ingredients: ["eggs", "spinach", "tomato"],
    minimumMatches: 2,
    directions: "Beat the eggs, stir in chopped spinach and tomato, then cook in a lightly oiled pan until set.",
  },
];
const STOP_WORDS = new Set([
  "a", "an", "and", "are", "can", "do", "find", "for", "get", "give",
  "i", "me", "my", "of", "on", "please", "product", "show", "some",
  "the", "to", "what", "whats", "with", "fresh", "fruit", "fruits",
  "vegetable", "vegetables", "veg", "dairy", "bakery", "snack", "snacks",
  "have", "got", "make", "made", "cook", "cooking", "recipe", "recipes",
  "meal", "meals", "easy", "quick", "using", "ingredients", "ingredient",
]);

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function findMentionedIngredients(message, products) {
  const search = message.toLowerCase();
  return products
    .filter((product) => {
      const aliases = [
        product.id,
        product.name,
        ...(INGREDIENT_ALIASES[product.id] || []),
      ];
      return aliases.some((alias) => new RegExp(`\\b${escapeRegex(alias.toLowerCase())}\\b`, "i").test(search));
    })
    .map((product) => product.id);
}

function findProducts(message, products) {
  const search = message.toLowerCase();
  const categoryHint = [
    [/\bfruits?\b/, "Fruits"],
    [/\b(veg|vegetables?)\b/, "Vegetables"],
    [/\bdairy\b/, "Dairy"],
    [/\bbakery\b/, "Bakery"],
    [/\bsnacks?\b/, "Snacks"],
  ].find(([pattern]) => pattern.test(search));
  const category = categoryHint
    ? products.find((product) => product.category.toLowerCase() === categoryHint[1].toLowerCase())?.category
    : null;
  if (category) {
    return products.filter((product) => product.category === category);
  }

  const mentioned = findMentionedIngredients(message, products);
  if (mentioned.length) {
    return mentioned
      .map((productId) => products.find((product) => product.id === productId))
      .filter(Boolean)
      .slice(0, 4);
  }

  const terms = search
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((term) => term && !STOP_WORDS.has(term) && !/^\d+$/.test(term));
  if (!terms.length) return [];

  return products
    .map((product) => {
      const name = product.name.toLowerCase();
      const searchable = `${name} ${product.detail} ${product.category} ${product.id}`.toLowerCase();
      const score = terms.reduce(
        (total, term) => total + (name.includes(term) ? 3 : searchable.includes(term) ? 1 : 0),
        0,
      );
      return { product, score };
    })
    .filter((result) => result.score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, 4)
    .map((result) => result.product);
}

function createRecipeSuggestions(ingredientIds, products) {
  const available = new Set(ingredientIds);
  return RECIPES
    .map((recipe) => {
      const matchedIngredients = recipe.ingredients.filter((id) => available.has(id));
      const missingIngredients = recipe.ingredients
        .filter((id) => !available.has(id))
        .map((id) => products.find((product) => product.id === id)?.name || id);
      return { ...recipe, matchedIngredients, missingIngredients };
    })
    .filter((recipe) => recipe.matchedIngredients.length >= recipe.minimumMatches)
    .sort((left, right) => (
      right.matchedIngredients.length / right.ingredients.length
      - left.matchedIngredients.length / left.ingredients.length
      || right.matchedIngredients.length - left.matchedIngredients.length
    ))
    .slice(0, 3);
}

function createReply(message, { products, cartItems, itemCount, total, mentionedIngredients }) {
  const query = message.toLowerCase();
  const suppliedIngredients = findMentionedIngredients(message, products);
  const recipeIntent = /\b(recipe|recipes|cook|cooking|meal|meals|make something|what can i make|what can i cook|what should i make|suggest something to eat)\b/.test(query);
  const ingredientList = /\b(i have|i've got|i got|have got|using|with)\b/.test(query);

  if (recipeIntent || (ingredientList && suppliedIngredients.length > 0)) {
    const cartIngredients = cartItems.map((item) => item.id);
    const ingredientIds = [...new Set(
      suppliedIngredients.length
        ? [...mentionedIngredients, ...suppliedIngredients]
        : mentionedIngredients.length
          ? mentionedIngredients
          : cartIngredients,
    )];
    const recipes = createRecipeSuggestions(ingredientIds, products);

    if (!recipes.length) {
      return {
        text: "I'd love to help! Tell me which groceries you have, such as “I have eggs, bread and milk,” or add a few items to your cart and ask me again.",
      };
    }

    return {
      text: `Here ${recipes.length === 1 ? "is" : "are"} ${recipes.length === 1 ? "an easy recipe" : "a few easy recipes"} using your ${suppliedIngredients.length || mentionedIngredients.length ? "ingredients" : "cart items"}. I’ve noted what you already have and what you might still need.`,
      recipeSuggestions: recipes,
    };
  }

  if (/^(hi|hello|hey|good morning|good evening)\b/.test(query) || /\bhelp\b/.test(query)) {
    return {
      text: "Hi there! I can help you find groceries, check delivery and payment details, or see what's in your cart. What can I help with?",
    };
  }

  if (/\bcart\b|\bbasket\b|\bmy bag\b/.test(query)) {
    if (!itemCount) return { text: "Your cart is empty at the moment. Want me to find something fresh for you?" };
    const itemSummary = cartItems.map((item) => `${item.quantity} × ${item.name}`).join(", ");
    return {
      text: `You've got ${itemCount} ${itemCount === 1 ? "item" : "items"}: ${itemSummary}. Your total is ${`₹${total}`}, including delivery.`,
    };
  }

  if (/\b(delivery|deliver|shipping|free delivery|delivery fee|delivery charge)\b/.test(query)) {
    return {
      text: "Delivery is free on orders of ₹299 or more. Orders below ₹299 have a ₹25 delivery fee.",
    };
  }

  if (/\b(pay|payment|cash|cod|upi|card)\b/.test(query)) {
    return {
      text: "Cash on delivery is available at checkout. This demo doesn't collect online payments.",
    };
  }

  if (/\b(return|refund|exchange)\b/.test(query)) {
    return {
      text: "Returns and refunds aren't available in this demo yet. Please check your items when they arrive.",
    };
  }

  const matches = findProducts(message, products);
  if (matches.length) {
    const wantsToAdd = /\b(add|put|include|buy)\b/.test(query);
    const quantity = Math.min(Number(query.match(/\b([1-9]\d*)\b/)?.[1] || 1), 50);
    if (wantsToAdd && matches.length === 1) {
      return {
        text: `Sure — I added ${quantity > 1 ? `${quantity} ` : ""}${matches[0].name} to your cart.`,
        action: { productId: matches[0].id, quantity },
      };
    }

    return {
      text: matches.length === 1
        ? `I found ${matches[0].name} for ₹${Number(matches[0].price).toFixed(0)}. Want me to add it to your cart?`
        : "Here are a few good finds. Tap one to add it to your cart.",
      productIds: matches.map((product) => product.id),
    };
  }

  return {
    text: "I couldn't find that just yet. Try a product name like milk or bananas, ask about delivery or cash on delivery, or say “show my cart”.",
  };
}

function Chatbot({ products, cartItems, itemCount, total, onAddToCart }) {
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState([
    {
      id: "welcome",
      role: "assistant",
      text: "Hey! I'm Dash, your DailyDash shopping buddy. Need help finding something?",
    },
  ]);
  const listRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, isOpen]);

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
  }, [isOpen]);

  function sendMessage(value) {
    const text = value.trim();
    if (!text) return;

    const mentionedIngredients = [...new Set(
      messages
        .filter((message) => message.role === "user")
        .flatMap((message) => findMentionedIngredients(message.text, products)),
    )];
    const reply = createReply(text, { products, cartItems, itemCount, total, mentionedIngredients });
    const additions = [{ id: `${Date.now()}-user`, role: "user", text }];
    if (reply.action) onAddToCart(reply.action.productId, reply.action.quantity);
    additions.push({ id: `${Date.now()}-assistant`, role: "assistant", ...reply });
    setMessages((current) => [...current, ...additions]);
    setDraft("");
  }

  function addProduct(product) {
    onAddToCart(product.id, 1);
    setMessages((current) => [
      ...current,
      {
        id: `${Date.now()}-added`,
        role: "assistant",
        text: `Added ${product.name} to your cart.`,
      },
    ]);
  }

  return (
    <div className="chatbot">
      {isOpen && (
        <section className="chat-panel" aria-label="DailyDash chat assistant">
          <header className="chat-header">
            <span className="chat-avatar" aria-hidden="true">d</span>
            <div className="chat-heading">
              <strong>Dash, your shopping buddy</strong>
              <span><i /> Here for your everyday</span>
            </div>
            <button className="chat-close" onClick={() => setIsOpen(false)} aria-label="Close chat">×</button>
          </header>

          <div className="chat-messages" ref={listRef} role="log" aria-live="polite" aria-relevant="additions">
            {messages.map((message) => (
              <div key={message.id} className={`chat-message ${message.role}`}>
                <p>{message.text}</p>
                {message.productIds?.length > 0 && (
                  <div className="chat-product-list">
                    {message.productIds.map((productId) => {
                      const product = products.find((entry) => entry.id === productId);
                      if (!product) return null;
                      return (
                        <div className="chat-product" key={product.id}>
                          <img src={product.image} alt="" />
                          <div><strong>{product.name}</strong><span>₹{Number(product.price).toFixed(0)}</span></div>
                          <button onClick={() => addProduct(product)} aria-label={`Add ${product.name} to cart`}>+</button>
                        </div>
                      );
                    })}
                  </div>
                )}
                {message.recipeSuggestions?.length > 0 && (
                  <div className="chat-recipe-list">
                    {message.recipeSuggestions.map((recipe) => {
                      const availableProducts = recipe.matchedIngredients
                        .map((id) => products.find((product) => product.id === id))
                        .filter(Boolean);
                      return (
                        <article className="chat-recipe" key={recipe.id}>
                          <div className="chat-recipe-title">
                            <span aria-hidden="true">✳</span>
                            <div><strong>{recipe.name}</strong><small>⏱ {recipe.minutes} min · easy</small></div>
                          </div>
                          <p className="chat-recipe-directions">{recipe.directions}</p>
                          <div className="chat-recipe-ingredients" aria-label="Ingredients you have">
                            {availableProducts.map((product) => (
                              <span key={product.id}>
                                <img src={product.image} alt="" />{product.name}
                              </span>
                            ))}
                          </div>
                          {recipe.missingIngredients.length > 0 && (
                            <p className="chat-recipe-missing">
                              Also need: {recipe.missingIngredients.join(", ")}
                            </p>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
            {messages.length === 1 && (
              <div className="chat-prompts" aria-label="Suggested questions">
                {QUICK_PROMPTS.map((prompt) => (
                  <button key={prompt} onClick={() => sendMessage(prompt)}>{prompt}</button>
                ))}
              </div>
            )}
          </div>

          <form
            className="chat-form"
            onSubmit={(event) => {
              event.preventDefault();
              sendMessage(draft);
            }}
          >
            <input
              ref={inputRef}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Ask me anything..."
              aria-label="Message Dash"
            />
            <button type="submit" disabled={!draft.trim()} aria-label="Send message">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12 20 4l-5 16-3-7-8-1Zm8 1 4-5" /></svg>
            </button>
          </form>
          <div className="chat-footnote">DailyDash assistant · Here to make shopping easier</div>
        </section>
      )}

      <button
        className={`chat-launcher ${isOpen ? "open" : ""}`}
        onClick={() => setIsOpen((open) => !open)}
        aria-label={isOpen ? "Close shopping assistant" : "Chat with shopping assistant"}
        aria-expanded={isOpen}
      >
        {isOpen ? (
          <span className="chat-launcher-close" aria-hidden="true">×</span>
        ) : (
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2 1-4A7.5 7.5 0 1 1 20 11.5Z" /><path d="M8 11.5h.01M12 11.5h.01M16 11.5h.01" /></svg>
        )}
        {!isOpen && <span className="chat-launcher-label">Need a hand?</span>}
      </button>
    </div>
  );
}

export default Chatbot;
