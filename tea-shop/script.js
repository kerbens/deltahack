/* ==========================================================================
   Leaf & Ember: script.js
   Vanilla JavaScript, no dependencies. The page works as plain HTML first;
   everything here layers on top of it.

    0. Config               6. Scroll reveal        12. Newsletter
    1. Helpers              7. Cart                 13. Booking dialog
    2. Toast                8. Filter chips         14. Opening hours
    3. Dialogs              9. Find your tea        15. Photo fallback
    4. Header              10. Steep timer          16. Footer year
    5. Mobile nav          11. Form helpers
   ========================================================================== */

(() => {
  'use strict';

  /* 0. Config --------------------------------------------------------------
     Fill these in before launch. While an endpoint is empty, the matching
     form shows a short preview note instead of pretending it sent anything. */

  const CONFIG = {
    locale: 'en-US',
    currency: 'USD',
    freeShippingFrom: 50,
    checkoutUrl: '',          // Shopify or Stripe Checkout link
    newsletterEndpoint: '',   // receives POST { email }
    bookingEndpoint: '',      // receives POST { name, email, date, time, guests }
    shopTimeZone: 'America/New_York',
    shopPhone: '(802) 555-0142',
  };

  const CART_KEY = 'leaf-ember.cart.v1';
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;


  /* 1. Helpers ------------------------------------------------------------ */

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const money = new Intl.NumberFormat(CONFIG.locale, { style: 'currency', currency: CONFIG.currency });
  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const pad2 = (n) => String(n).padStart(2, '0');

  // The shop's own date and time, wherever the visitor is. Opening hours and
  // tasting slots both follow it.
  const clockOptions = { year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' };
  let shopClock;
  try {
    shopClock = new Intl.DateTimeFormat('en-US', { ...clockOptions, timeZone: CONFIG.shopTimeZone });
  } catch {
    shopClock = new Intl.DateTimeFormat('en-US', clockOptions); // unknown time zone: use the visitor's clock
  }
  const shopNow = () => {
    const parts = Object.fromEntries(shopClock.formatToParts(new Date()).map((p) => [p.type, p.value]));
    return {
      // The shop's calendar date as a local midnight, so it compares cleanly with date-input values.
      date: new Date(Number(parts.year), Number(parts.month) - 1, Number(parts.day)),
      day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday),
      hours: Number(parts.hour) + Number(parts.minute) / 60,
    };
  };

  const store = {
    read(key) {
      try { return window.localStorage.getItem(key); } catch { return null; }
    },
    write(key, value) {
      try { window.localStorage.setItem(key, value); } catch { /* Storage blocked: the cart still works for this visit. */ }
    },
  };

  const announcer = $('#announcer');
  const announce = (message) => {
    if (!announcer) return;
    announcer.textContent = '';
    window.setTimeout(() => { announcer.textContent = message; }, 60);
  };

  // Restart a CSS animation by toggling its class.
  const replay = (el, className) => {
    if (!el || reducedMotion.matches) return;
    el.classList.remove(className);
    void el.offsetWidth;
    el.classList.add(className);
  };

  document.documentElement.classList.add('js');


  /* 2. Toast -------------------------------------------------------------- */

  const toast = $('#toast');
  const toastText = $('.toast__text', toast || document);
  const toastAction = $('.toast__action', toast || document);
  let toastTimer = 0;
  let toastCallback = null;

  const hideToastLater = () => {
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { if (toast) toast.hidden = true; }, 4500);
  };

  function showToast(message, { actionLabel = '', onAction = null } = {}) {
    if (!toast) return;
    toastText.textContent = message;
    toastCallback = onAction;
    toastAction.hidden = !actionLabel;
    toastAction.textContent = actionLabel;
    toast.hidden = false;
    toast.style.animation = 'none';
    void toast.offsetWidth;
    toast.style.animation = '';
    announce(message);
    hideToastLater();
  }

  if (toast) {
    toast.addEventListener('mouseenter', () => window.clearTimeout(toastTimer));
    toast.addEventListener('mouseleave', hideToastLater);
    toast.addEventListener('focusin', () => window.clearTimeout(toastTimer));
    toast.addEventListener('focusout', hideToastLater);
    toastAction.addEventListener('click', () => {
      toast.hidden = true;
      if (toastCallback) toastCallback();
    });
  }


  /* 3. Dialogs (cart drawer and booking) ---------------------------------- */

  let lastFocus = null;

  // returnTo is where focus goes when the dialog closes.
  function openDialog(dialog, returnTo = document.activeElement) {
    if (!dialog || dialog.open) return;
    if (menuIsOpen()) setMenu(false);
    lastFocus = returnTo;
    dialog.showModal();
  }

  $$('dialog').forEach((dialog) => {
    // A click on the backdrop closes the dialog. The press and the release both
    // have to land outside the panel, so a text selection dragged past its edge
    // doesn't throw away a half-filled form.
    const outside = (event) => {
      const box = dialog.getBoundingClientRect();
      return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
    };
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (event) => {
      pressedOutside = event.target === dialog && outside(event);
    });
    dialog.addEventListener('click', (event) => {
      if (pressedOutside && event.target === dialog && outside(event)) dialog.close();
      pressedOutside = false;
    });
    dialog.addEventListener('close', () => {
      if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
      lastFocus = null;
    });
  });

  document.addEventListener('click', (event) => {
    const closer = event.target.closest('[data-close-dialog]');
    if (closer) closer.closest('dialog')?.close();
  });


  /* 4. Header: translucent once the page scrolls, current section marked --- */

  const header = $('.site-header');
  const sentinel = $('#top-sentinel');

  if (header && sentinel && 'IntersectionObserver' in window) {
    const stuckObserver = new IntersectionObserver(([entry]) => {
      header.classList.toggle('is-stuck', !entry.isIntersecting);
    });
    stuckObserver.observe(sentinel);
  }

  const navLinks = $$('.nav__link');
  if (navLinks.length && 'IntersectionObserver' in window) {
    const spyObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        navLinks.forEach((link) => {
          if (link.getAttribute('href') === `#${entry.target.id}`) link.setAttribute('aria-current', 'true');
          else link.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    $$('main > section').forEach((section) => spyObserver.observe(section));
  }


  /* 5. Mobile nav --------------------------------------------------------- */

  const menuButton = $('#menu-toggle');
  const mobileNav = $('#mobile-nav');
  const pageRegions = [$('main'), $('.site-footer')].filter(Boolean);

  function menuIsOpen() {
    return menuButton?.getAttribute('aria-expanded') === 'true';
  }

  function setMenu(open, { returnFocus = false } = {}) {
    if (!menuButton || !mobileNav) return;
    menuButton.setAttribute('aria-expanded', String(open));
    menuButton.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    mobileNav.classList.toggle('is-open', open);
    mobileNav.inert = !open;
    document.body.classList.toggle('menu-open', open);
    pageRegions.forEach((region) => { region.inert = open; });
    if (open) $('a', mobileNav)?.focus({ preventScroll: true });
    else if (returnFocus) menuButton.focus();
  }

  menuButton?.addEventListener('click', () => setMenu(!menuIsOpen()));

  mobileNav?.addEventListener('click', (event) => {
    if (event.target.closest('a')) setMenu(false);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menuIsOpen()) setMenu(false, { returnFocus: true });
  });

  window.matchMedia('(min-width: 760px)').addEventListener('change', (event) => {
    if (event.matches && menuIsOpen()) setMenu(false);
  });


  /* 6. Scroll reveal ------------------------------------------------------ */

  const revealables = $$('[data-reveal]');
  if ('IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        revealObserver.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    revealables.forEach((el) => revealObserver.observe(el));
  } else {
    revealables.forEach((el) => el.classList.add('is-visible'));
  }


  /* 7. Cart ----------------------------------------------------------------
     The catalogue lives in the HTML: any element with data-product-id can be
     sold. Lines are stored as [{ id, qty }] in localStorage. */

  const catalog = new Map();
  $$('[data-product-id]').forEach((el) => {
    const { productId: id, name, price, image, variant, max } = el.dataset;
    if (!id || catalog.has(id)) return;
    catalog.set(id, {
      id,
      name,
      price: Number(price),
      image: image || '',
      variant: variant || '50 g pouch',
      max: Number(max) || 10,
    });
  });

  const loadCart = () => {
    try {
      const saved = JSON.parse(store.read(CART_KEY) || '[]');
      if (!Array.isArray(saved)) return [];
      return saved
        .filter((line) => line && catalog.has(line.id) && Number.isInteger(line.qty) && line.qty > 0)
        .map((line) => ({ id: line.id, qty: Math.min(line.qty, catalog.get(line.id).max) }));
    } catch {
      return [];
    }
  };

  let cart = loadCart();

  const cartCount = () => cart.reduce((sum, line) => sum + line.qty, 0);
  const cartTotal = () => cart.reduce((sum, line) => sum + catalog.get(line.id).price * line.qty, 0);

  const drawer = $('#cart-drawer');
  const cartButton = $('#cart-button');
  const ui = {
    count: $('#cart-count'),
    titleCount: $('#cart-title-count'),
    lines: $('#cart-lines'),
    empty: $('#cart-empty'),
    foot: $('#cart-foot'),
    meter: $('#ship-meter'),
    meterText: $('#ship-meter-text'),
    meterBar: $('#ship-meter-bar'),
    subtotal: $('#cart-subtotal'),
    checkout: $('#checkout'),
    checkoutNote: $('#checkout-note'),
    template: $('#cart-line-template'),
  };
  const cartReady = Boolean(cartButton) && Object.values(ui).every(Boolean);

  const buildLine = (line) => {
    const product = catalog.get(line.id);
    const node = ui.template.content.firstElementChild.cloneNode(true);
    node.dataset.id = product.id;

    const img = $('img', node);
    if (product.image) img.src = product.image;
    else img.closest('.media').classList.add('is-missing');

    $('.cart-line__name', node).textContent = product.name;
    $('.cart-line__variant', node).textContent = `${product.variant}, ${money.format(product.price)} each`;
    $('.qty', node).setAttribute('aria-label', `Quantity of ${product.name}`);
    $('.qty__value', node).textContent = String(line.qty);

    const dec = $('[data-qty="dec"]', node);
    const inc = $('[data-qty="inc"]', node);
    dec.setAttribute('aria-label', line.qty === 1 ? `Remove ${product.name}` : `One fewer ${product.name}`);
    inc.setAttribute('aria-label', `One more ${product.name}`);
    inc.disabled = line.qty >= product.max;

    $('.cart-line__price', node).textContent = money.format(product.price * line.qty);
    $('[data-remove]', node).setAttribute('aria-label', `Remove ${product.name} from cart`);
    return node;
  };

  const renderCart = () => {
    if (!cartReady) return;
    const count = cartCount();
    const total = cartTotal();

    // Remember the focused control so re-rendering the list keeps keyboard users in place.
    const active = document.activeElement;
    const activeLine = active && active.closest ? active.closest('.cart-line') : null;
    const restore = activeLine
      ? { id: activeLine.dataset.id, qty: active.dataset.qty || '', remove: active.hasAttribute('data-remove') }
      : null;

    ui.count.textContent = String(count);
    ui.count.hidden = count === 0;
    ui.titleCount.textContent = count ? `(${count})` : '';
    cartButton.setAttribute('aria-label', count ? `Cart, ${plural(count, 'item')}` : 'Cart, empty');

    ui.lines.replaceChildren(...cart.map(buildLine));
    ui.empty.hidden = count > 0;
    ui.foot.hidden = count === 0;
    ui.meter.hidden = count === 0;
    ui.checkoutNote.hidden = true;
    ui.subtotal.textContent = money.format(total);

    const remaining = CONFIG.freeShippingFrom - total;
    ui.meterText.textContent = remaining > 0
      ? `Add ${money.format(remaining)} more and shipping is free.`
      : 'Your order ships free.';
    ui.meterBar.style.setProperty('--fill', String(Math.min(1, total / CONFIG.freeShippingFrom)));

    if (restore) {
      const line = $(`.cart-line[data-id="${CSS.escape(restore.id)}"]`, ui.lines);
      let target = null;
      if (line && restore.qty) target = $(`[data-qty="${restore.qty}"]`, line);
      if (line && restore.remove) target = $('[data-remove]', line);
      if (target && target.disabled) target = $('[data-qty="dec"]', line);
      if (!target) target = $('.cart-line [data-qty="dec"]', ui.lines) || $('#cart-empty a', drawer) || $('.drawer__close', drawer);
      target?.focus();
    }
  };

  const commitCart = () => {
    store.write(CART_KEY, JSON.stringify(cart));
    renderCart();
  };

  const addToCart = (id) => {
    const product = catalog.get(id);
    if (!product) return false;
    const line = cart.find((item) => item.id === id);
    if (line && line.qty >= product.max) {
      showToast(`${product.name} is already in your cart.`, { actionLabel: 'View cart', onAction: openCartFromToast });
      return false;
    }
    if (line) line.qty += 1;
    else cart.push({ id, qty: 1 });
    commitCart();
    return true;
  };

  const setQty = (id, qty) => {
    const product = catalog.get(id);
    if (!product) return;
    if (qty <= 0) {
      cart = cart.filter((item) => item.id !== id);
    } else {
      const line = cart.find((item) => item.id === id);
      if (line) line.qty = Math.min(qty, product.max);
    }
    commitCart();
  };

  function openCart() {
    openDialog(drawer);
  }

  // The toast hides before its action runs, so focus comes back to the cart button.
  const openCartFromToast = () => openDialog(drawer, cartButton);

  const confirmAdded = (button) => {
    const label = $('.btn__label', button) || button;
    if (!button.dataset.label) button.dataset.label = label.textContent;
    label.textContent = 'Added';
    button.classList.add('is-added');
    window.clearTimeout(Number(button.dataset.resetTimer));
    button.dataset.resetTimer = String(window.setTimeout(() => {
      label.textContent = button.dataset.label;
      button.classList.remove('is-added');
    }, 1800));
  };

  document.addEventListener('click', (event) => {
    const addButton = event.target.closest('[data-add]');
    if (addButton) {
      const id = addButton.dataset.add;
      if (!addToCart(id)) return;
      replay(ui.count, 'is-bumping');
      confirmAdded(addButton);
      showToast(`${catalog.get(id).name} is in your cart.`, { actionLabel: 'View cart', onAction: openCartFromToast });
      return;
    }
    if (event.target.closest('[data-open-cart]')) openCart();
  });

  cartButton?.addEventListener('click', openCart);

  ui.lines?.addEventListener('click', (event) => {
    const lineEl = event.target.closest('.cart-line');
    if (!lineEl) return;
    const { id } = lineEl.dataset;
    const line = cart.find((item) => item.id === id);
    const product = catalog.get(id);
    if (!line || !product) return;

    if (event.target.closest('[data-qty="inc"]')) {
      const next = Math.min(line.qty + 1, product.max);
      setQty(id, next);
      announce(`${product.name}: ${next} in your cart.`);
    } else if (event.target.closest('[data-qty="dec"]')) {
      const next = line.qty - 1;
      setQty(id, next);
      announce(next === 0 ? `${product.name} removed from your cart.` : `${product.name}: ${next} in your cart.`);
    } else if (event.target.closest('[data-remove]')) {
      setQty(id, 0);
      announce(`${product.name} removed from your cart.`);
    }
  });

  ui.checkout?.addEventListener('click', () => {
    if (CONFIG.checkoutUrl) {
      window.location.assign(CONFIG.checkoutUrl);
      return;
    }
    ui.checkoutNote.hidden = false;
  });

  // Keep several open tabs in step. A null key means another tab cleared storage.
  window.addEventListener('storage', (event) => {
    if (event.key !== null && event.key !== CART_KEY) return;
    cart = loadCart();
    renderCart();
  });

  renderCart();


  /* 8. Filter chips ------------------------------------------------------- */

  const chips = $$('[data-filter]');
  const productCards = $$('.product');
  const filterStatus = $('#filter-status');

  chips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const type = chip.dataset.filter;
      chips.forEach((other) => other.setAttribute('aria-pressed', String(other === chip)));

      let shown = 0;
      productCards.forEach((card) => {
        const match = type === 'all' || card.dataset.type === type;
        if (!match) {
          card.hidden = true;
          return;
        }
        shown += 1;
        if (card.hidden) {
          card.hidden = false;
          replay(card, 'is-entering');
        }
      });

      if (filterStatus) {
        filterStatus.textContent = type === 'all'
          ? `Showing all ${shown} teas.`
          : `Showing ${plural(shown, `${chip.dataset.label} tea`)}.`;
      }
    });
  });


  /* 9. Find your tea ------------------------------------------------------
     Three answers score every tea on the shelf: flavor counts most, then the
     time of day, then mood. In the evening, caffeine costs points. */

  const quiz = $('#quiz');
  if (quiz && productCards.length) {
    const steps = $$('.quiz__step', quiz);
    const result = $('#quiz-result');
    const progressText = $('#quiz-progress-text');
    const bars = $$('.quiz__bar span', quiz);
    const nav = $('.quiz__nav', quiz);
    const backButton = $('#quiz-back');
    const answers = {};
    let current = 0;
    let advancing = false;
    let pending = 0;

    // An answer moves on after a short pause; Back or restart in that pause cancels it.
    const cancelPending = () => {
      window.clearTimeout(pending);
      advancing = false;
    };

    const setProgress = (index, finished) => {
      progressText.textContent = finished ? 'Your match' : `Question ${index + 1} of ${steps.length}`;
      bars.forEach((bar, i) => bar.classList.toggle('is-done', finished || i <= index));
    };

    const showStep = (index, { focus = true } = {}) => {
      current = index;
      steps.forEach((step, i) => { step.hidden = i !== index; });
      result.hidden = true;
      nav.hidden = false;
      backButton.hidden = index === 0;
      setProgress(index, false);
      if (focus) $('.quiz__q', steps[index]).focus();
    };

    const has = (list, value) => (list || '').split(' ').includes(value);

    const recommend = () => {
      let best = productCards[0];
      let bestScore = -Infinity;
      productCards.forEach((card) => {
        const { flavor, time, mood, caffeine } = card.dataset;
        let score = 0;
        if (has(flavor, answers.flavor)) score += 3;
        if (has(time, answers.time)) score += 2;
        if (has(mood, answers.mood)) score += 1;
        if (answers.time === 'evening') score -= Number(caffeine) || 0;
        if (score > bestScore) {
          best = card;
          bestScore = score;
        }
      });
      return best;
    };

    const showResult = () => {
      const card = recommend();
      const id = card.dataset.productId;
      const product = catalog.get(id);
      const cardImg = $('.product__media img', card);
      const img = $('.quiz-result__media img', result);
      $('.quiz-result__media', result).classList.remove('is-missing');
      img.src = card.dataset.imageLarge || cardImg.currentSrc || cardImg.src;
      img.alt = cardImg.alt;

      $('.quiz-result__name', result).textContent = product.name;
      $('.quiz-result__notes', result).textContent = $('.product__notes', card).textContent;
      $('.quiz-result__why', result).textContent = card.dataset.why;
      $('.quiz-result__brew', result).textContent = card.dataset.brew;
      $('[data-add]', result).dataset.add = id;
      $('.quiz-result [data-add] .sr-only', quiz).textContent = `: ${product.name}`;

      steps.forEach((step) => { step.hidden = true; });
      nav.hidden = true;
      result.hidden = false;
      setProgress(steps.length - 1, true);
      $('.quiz-result__name', result).focus();
    };

    quiz.addEventListener('click', (event) => {
      const option = event.target.closest('.quiz__option');
      if (option && !advancing) {
        const step = option.closest('.quiz__step');
        answers[step.dataset.key] = option.dataset.value;
        $$('.quiz__option', step).forEach((other) => other.setAttribute('aria-pressed', String(other === option)));
        advancing = true;
        pending = window.setTimeout(() => {
          advancing = false;
          if (current < steps.length - 1) showStep(current + 1);
          else showResult();
        }, reducedMotion.matches ? 0 : 260);
        return;
      }

      if (event.target.closest('#quiz-back') && current > 0) {
        cancelPending();
        showStep(current - 1);
      }

      if (event.target.closest('#quiz-restart')) {
        cancelPending();
        Object.keys(answers).forEach((key) => { delete answers[key]; });
        $$('.quiz__option', quiz).forEach((other) => other.setAttribute('aria-pressed', 'false'));
        showStep(0);
      }
    });

    showStep(0, { focus: false });
  }


  /* 10. Steep timer -------------------------------------------------------
     One timer at a time. The cup in the timer darkens to the tea's real
     liquor color as it steeps, and a soft two-note chime marks the end. */

  const timerEl = $('#steep-timer');
  if (timerEl) {
    const timerLabel = $('.timer__label', timerEl);
    const timerTime = $('.timer__time', timerEl);
    const toggle = $('#timer-toggle');
    const closeButton = $('#timer-close');
    const baseTitle = document.title;
    const toggleLabels = { pause: 'Pause timer', resume: 'Resume timer', again: 'Steep again' };
    let state = null;
    let ticker = 0;
    let audio = null;
    let trigger = null;

    const clock = (seconds) => {
      const s = Math.max(0, Math.ceil(seconds));
      return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    };

    const spoken = (seconds) => {
      const m = Math.floor(seconds / 60);
      const s = seconds % 60;
      return [m ? plural(m, 'minute') : '', s ? plural(s, 'second') : ''].filter(Boolean).join(' ');
    };

    const setToggle = (mode) => {
      toggle.dataset.state = mode;
      toggle.setAttribute('aria-label', toggleLabels[mode]);
    };

    // Audio needs a user gesture, so the context opens when a timer starts.
    const primeAudio = () => {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!audio && Ctx) audio = new Ctx();
        if (audio && audio.state === 'suspended') audio.resume().catch(() => {});
      } catch {
        audio = null;
      }
    };

    const chime = () => {
      if (!audio) return;
      const now = audio.currentTime;
      [659.25, 987.77].forEach((frequency, i) => {
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        const start = now + i * 0.22;
        osc.type = 'sine';
        osc.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.14, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.6);
        osc.connect(gain).connect(audio.destination);
        osc.start(start);
        osc.stop(start + 1.7);
      });
    };

    const secondsLeft = () => (state.running ? (state.endsAt - Date.now()) / 1000 : state.remaining);

    const finish = () => {
      window.clearInterval(ticker);
      state.running = false;
      state.done = true;
      state.remaining = 0;
      timerEl.style.setProperty('--p', '1');
      timerEl.classList.add('is-done');
      timerLabel.textContent = `${state.name} is ready`;
      timerTime.textContent = '0:00';
      setToggle('again');
      document.title = `Ready: ${state.name} · ${baseTitle}`;
      announce(`${state.name} is ready. Pour it now.`);
      chime();
      if (navigator.vibrate) navigator.vibrate(200);
    };

    const tick = () => {
      const left = secondsLeft();
      if (left <= 0) {
        finish();
        return;
      }
      timerEl.style.setProperty('--p', (1 - left / state.total).toFixed(4));
      timerTime.textContent = clock(left);
      if (state.running) document.title = `${clock(left)} ${state.name} · ${baseTitle}`;
    };

    const start = ({ name, seconds, color, verb = 'steeping' }) => {
      primeAudio();
      window.clearInterval(ticker);
      state = { name, color, verb, total: seconds, remaining: seconds, endsAt: Date.now() + seconds * 1000, running: true, done: false };
      timerEl.style.setProperty('--c', color);
      timerEl.style.setProperty('--p', '0');
      timerEl.classList.remove('is-done');
      timerEl.hidden = false;
      document.body.classList.add('has-timer');
      timerLabel.textContent = `${name} ${verb}`;
      setToggle('pause');
      ticker = window.setInterval(tick, 250);
      tick();
      announce(`${name} timer started: ${spoken(seconds)}.`);
    };

    const pause = () => {
      state.remaining = Math.max(0, secondsLeft());
      state.running = false;
      window.clearInterval(ticker);
      setToggle('resume');
      timerLabel.textContent = `${state.name} paused`;
      document.title = baseTitle;
      announce('Timer paused.');
    };

    const resume = () => {
      state.endsAt = Date.now() + state.remaining * 1000;
      state.running = true;
      setToggle('pause');
      timerLabel.textContent = `${state.name} ${state.verb}`;
      ticker = window.setInterval(tick, 250);
      tick();
      announce('Timer resumed.');
    };

    const stop = () => {
      window.clearInterval(ticker);
      state = null;
      timerEl.hidden = true;
      document.body.classList.remove('has-timer');
      document.title = baseTitle;
    };

    document.addEventListener('click', (event) => {
      const button = event.target.closest('[data-timer]');
      if (!button) return;
      trigger = button;
      const card = button.closest('.brew-card');
      const color = card ? getComputedStyle(card).getPropertyValue('--c').trim() : '';
      start({
        name: button.dataset.timerName,
        seconds: Number(button.dataset.timer),
        color,
        verb: button.dataset.timerVerb || 'steeping',
      });
    });

    toggle.addEventListener('click', () => {
      if (!state) return;
      if (state.done) start({ name: state.name, seconds: state.total, color: state.color, verb: state.verb });
      else if (state.running) pause();
      else resume();
    });

    closeButton.addEventListener('click', () => {
      stop();
      announce('Timer closed.');
      if (trigger && document.contains(trigger)) trigger.focus();
    });
  }


  /* 11. Form helpers ------------------------------------------------------ */

  const showError = (control, errorEl, message) => {
    if (!errorEl) return;
    errorEl.textContent = message;
    errorEl.hidden = false;
    control.setAttribute('aria-invalid', 'true');
  };

  const clearError = (control, errorEl) => {
    if (!errorEl) return;
    errorEl.textContent = '';
    errorEl.hidden = true;
    control.removeAttribute('aria-invalid');
  };

  const postJSON = async (url, body) => {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`Request failed with ${response.status}`);
  };


  /* 12. Newsletter -------------------------------------------------------- */

  const newsletter = $('#newsletter-form');
  if (newsletter) {
    const input = $('#newsletter-email');
    const error = $('#newsletter-error');
    const success = $('#newsletter-success');
    const successTitle = $('#newsletter-success-title');
    const successText = $('#newsletter-success-text');
    const submit = $('button[type="submit"]', newsletter);

    newsletter.addEventListener('submit', async (event) => {
      event.preventDefault();
      const email = input.value.trim();
      input.value = email;

      if (!email) {
        showError(input, error, 'Enter your email address to get the letters.');
        input.focus();
        return;
      }
      if (!EMAIL_RE.test(email)) {
        showError(input, error, 'That address looks incomplete. It should look like name@example.com.');
        input.focus();
        return;
      }

      clearError(input, error);
      submit.disabled = true;
      try {
        if (CONFIG.newsletterEndpoint) {
          await postJSON(CONFIG.newsletterEndpoint, { email });
          successTitle.textContent = 'You’re on the list.';
          successText.textContent = 'The next letter goes out on the first Sunday of the month.';
        } else {
          // No mailing service yet: confirm the address checked out, and say plainly that nothing was sent.
          successTitle.textContent = 'That address looks right.';
          successText.textContent = 'Sign-ups aren’t connected in this preview, so nothing was sent and you’re not on a list yet.';
        }
        newsletter.hidden = true;
        success.hidden = false;
        success.focus();
      } catch {
        showError(input, error, 'The sign-up didn’t go through. Try again in a minute.');
      } finally {
        submit.disabled = false;
      }
    });

    input.addEventListener('input', () => {
      if (input.hasAttribute('aria-invalid') && EMAIL_RE.test(input.value.trim())) clearError(input, error);
    });
  }


  /* 13. Booking dialog ---------------------------------------------------- */

  const booking = $('#booking');
  if (booking) {
    const form = $('#booking-form');
    const done = $('#booking-done');
    const formError = $('#booking-form-error');
    const name = $('#book-name');
    const email = $('#book-email');
    const date = $('#book-date');
    const guests = $('#book-guests');
    const slotGroup = $('#book-time');
    const slots = $$('input[name="time"]', form);
    const errorFor = (id) => $(`#${id}-error`);

    const localISO = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    const parseLocal = (value) => {
      const [y, m, d] = String(value).split('-').map(Number);
      return y && m && d ? new Date(y, m - 1, d) : null;
    };
    // Each slot input carries its start hour in shop time, e.g. data-start="14".
    const lastStart = Math.max(...slots.map((input) => Number(input.dataset.start) || 0));
    // The first Saturday that still has a tasting to come, in shop time.
    const nextSaturday = () => {
      const { date: d, hours } = shopNow();
      let ahead = (6 - d.getDay() + 7) % 7;
      if (ahead === 0 && hours >= lastStart) ahead = 7;
      d.setDate(d.getDate() + ahead);
      return d;
    };
    const longDate = new Intl.DateTimeFormat(CONFIG.locale, { weekday: 'long', month: 'long', day: 'numeric' });
    const weekday = new Intl.DateTimeFormat(CONFIG.locale, { weekday: 'long' });

    date.min = localISO(nextSaturday());

    document.addEventListener('click', (event) => {
      if (!event.target.closest('[data-open-booking]')) return;
      date.min = localISO(nextSaturday());
      form.hidden = false;
      done.hidden = true;
      formError.hidden = true;
      openDialog(booking);
    });

    const validate = () => {
      const invalid = [];
      const check = (control, errorEl, message) => {
        if (message) {
          showError(control, errorEl, message);
          invalid.push(control === slotGroup ? slots[0] : control);
        } else {
          clearError(control, errorEl);
        }
      };

      const nameValue = name.value.trim();
      check(name, errorFor('book-name'), nameValue ? '' : 'Add the name to put on the booking.');

      const emailValue = email.value.trim();
      let emailMessage = '';
      if (!emailValue) emailMessage = 'Add an email so we can confirm your seats.';
      else if (!EMAIL_RE.test(emailValue)) emailMessage = 'Use an address like name@example.com.';
      check(email, errorFor('book-email'), emailMessage);

      const { date: shopToday, hours: shopHours } = shopNow();
      const picked = parseLocal(date.value);
      const isShopToday = Boolean(picked) && picked.getTime() === shopToday.getTime();
      const started = (input) => isShopToday && shopHours >= Number(input.dataset.start);

      let dateMessage = '';
      if (!picked) dateMessage = 'Pick a Saturday.';
      else if (picked < shopToday) dateMessage = 'That date has passed. Pick an upcoming Saturday.';
      else if (picked.getDay() !== 6) dateMessage = `Tastings run on Saturdays, and that date is a ${weekday.format(picked)}.`;
      else if (slots.every(started)) dateMessage = 'Today’s tastings have started. Pick an upcoming Saturday.';
      check(date, errorFor('book-date'), dateMessage);

      const slot = slots.find((input) => input.checked);
      let slotMessage = '';
      if (!slot) slotMessage = 'Choose 11 am or 2 pm.';
      else if (!dateMessage && started(slot)) {
        const later = slots.filter((input) => !started(input)).map((input) => input.value);
        slotMessage = `The ${slot.value} tasting has started. Choose ${later.join(' or ')} or another Saturday.`;
      }
      check(slotGroup, errorFor('book-time'), slotMessage);

      const guestCount = Number(guests.value);
      check(guests, errorFor('book-guests'), guestCount >= 1 && guestCount <= 6 ? '' : 'Choose between 1 and 6 guests.');

      return {
        invalid,
        data: { name: nameValue, email: emailValue, date: date.value, time: slot ? slot.value : '', guests: guestCount },
      };
    };

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const { invalid, data } = validate();
      if (invalid.length) {
        invalid[0].focus();
        return;
      }

      const submit = $('button[type="submit"]', form);
      submit.disabled = true;
      formError.hidden = true;
      try {
        if (CONFIG.bookingEndpoint) await postJSON(CONFIG.bookingEndpoint, data);
        const when = `${longDate.format(parseLocal(data.date))} at ${data.time}`;
        const firstName = data.name.split(/\s+/)[0];
        $('#booking-summary').textContent = CONFIG.bookingEndpoint
          ? `Thanks, ${firstName}. We have your request for ${plural(data.guests, 'seat')} on ${when}.`
          : `${firstName}, your request: ${plural(data.guests, 'seat')} on ${when}.`;
        $('#booking-next').textContent = CONFIG.bookingEndpoint
          ? `We’ll email ${data.email} within a day to confirm.`
          : `This preview doesn’t send bookings yet. Call ${CONFIG.shopPhone} to hold the seats.`;
        form.reset();
        form.hidden = true;
        done.hidden = false;
        done.focus();
      } catch {
        formError.textContent = `We couldn’t send that. Call ${CONFIG.shopPhone} and we’ll book you in.`;
        formError.hidden = false;
      } finally {
        submit.disabled = false;
      }
    });

    [name, email, date, guests].forEach((control) => {
      control.addEventListener('change', () => {
        if (control.hasAttribute('aria-invalid')) validate();
      });
    });
    slots.forEach((input) => input.addEventListener('change', () => clearError(slotGroup, errorFor('book-time'))));
  }


  /* 14. Opening hours: mark today and say whether the bar is open --------- */

  const hours = $('#hours');
  const openStatus = $('#open-status');
  if (hours && openStatus) {
    const rows = $$('dt[data-days]', hours);
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

    const scheduleFor = (d) => {
      const row = rows.find((r) => r.dataset.days.split(' ').map(Number).includes(d));
      return row ? { row, open: Number(row.dataset.open), close: Number(row.dataset.close) } : null;
    };
    // 18 -> "6 pm", 17.5 -> "5:30 pm"
    const hourLabel = (h) => {
      const hour = Math.floor(h);
      const minutes = Math.round((h - hour) * 60);
      return `${((hour + 11) % 12) + 1}${minutes ? `:${pad2(minutes)}` : ''} ${hour >= 12 ? 'pm' : 'am'}`;
    };

    const updateOpenStatus = () => {
      const { day, hours: now } = shopNow();
      $$('.is-today', hours).forEach((el) => el.classList.remove('is-today'));
      openStatus.classList.remove('is-open');
      openStatus.textContent = '';
      if (day < 0) {
        openStatus.hidden = true;
        return;
      }

      const todays = scheduleFor(day);
      if (todays) {
        todays.row.classList.add('is-today');
        todays.row.nextElementSibling?.classList.add('is-today');
      }

      if (todays && todays.open && now >= todays.open && now < todays.close) {
        openStatus.textContent = `Open now, until ${hourLabel(todays.close)}`;
        openStatus.classList.add('is-open');
      } else {
        for (let i = 0; i < 8; i += 1) {
          const d = (day + i) % 7;
          const s = scheduleFor(d);
          if (!s || !s.open || (i === 0 && now >= s.open)) continue;
          const when = i === 0 ? 'today' : i === 1 ? 'tomorrow' : dayNames[d];
          openStatus.textContent = `Closed now. Opens ${when} at ${hourLabel(s.open)}`;
          break;
        }
      }
      openStatus.hidden = !openStatus.textContent;
    };

    // Keep the badge true for a tab left open past opening or closing time.
    updateOpenStatus();
    window.setInterval(updateOpenStatus, 60 * 1000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) updateOpenStatus();
    });
  }


  /* 15. Photo fallback: a drawn leaf replaces any photo that fails -------- */

  const markMissing = (img) => img.closest('.media')?.classList.add('is-missing');
  document.addEventListener('error', (event) => {
    if (event.target instanceof HTMLImageElement) markMissing(event.target);
  }, true);
  $$('.media img').forEach((img) => {
    if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) markMissing(img);
  });


  /* 16. Footer year ------------------------------------------------------- */

  $$('[data-year]').forEach((el) => { el.textContent = String(new Date().getFullYear()); });
})();
