(function () {
  "use strict";

  var cfg = window.TRIPJOT_CONFIG || {};

  /* ---------- Analytics ----------
     track() sends an event to whichever free analytics tool is added to the page later
     (Umami, GoatCounter, Meta Pixel). Until then it only logs to the browser console.
     Events: app_store_click, calculator_used, feedback_sent. Visits are counted by the tool itself. */
  function track(name, props) {
    try {
      if (window.umami && typeof window.umami.track === "function") window.umami.track(name, props);
      if (window.goatcounter && typeof window.goatcounter.count === "function") {
        window.goatcounter.count({ path: "event-" + name, title: name, event: true });
      }
    } catch (e) { /* never break the page because of analytics */ }
    if (window.console) console.info("[track]", name, props || "");
  }

  document.querySelectorAll("[data-track]").forEach(function (el) {
    el.addEventListener("click", function () { track(el.getAttribute("data-track")); });
  });

  /* ---------- Contact links ---------- */
  var email = cfg.contactEmail || "";
  var hasEmail = email.indexOf("@") > 0;
  document.querySelectorAll("[data-contact-link]").forEach(function (a) {
    if (hasEmail) a.href = "mailto:" + email;
  });
  document.querySelectorAll("[data-contact-text]").forEach(function (el) {
    if (email) el.textContent = email;
    if (hasEmail) {
      el.classList.remove("ph");
      if (el.tagName === "A") el.href = "mailto:" + email;
    }
  });
  document.querySelectorAll("[data-owner]").forEach(function (el) {
    if (cfg.ownerName) el.textContent = cfg.ownerName;
    if (cfg.ownerName && cfg.ownerName.charAt(0) !== "[") el.classList.remove("ph");
  });

  /* ---------- Calculator ----------
     yearMiles = weekly × 46
     approved  = 55p × first 10,000 + 25p above (35p from 6 April 2027)
     gap       = max(0, approved − employer rate × yearMiles)
     taxBack   = gap × tax rate                                         */
  var WEEKS = 46;
  var FIRST_BAND = 10000;

  function overRateFor(date) {
    // UK tax year starting 6 April 2027 uses 35p above 10,000 miles.
    return date >= new Date(2027, 3, 6) ? 0.35 : 0.25;
  }

  function taxBack(weeklyMiles, employerPence, taxRate, overRate) {
    var yearMiles = Math.max(0, weeklyMiles) * WEEKS;
    var approved = 0.55 * Math.min(yearMiles, FIRST_BAND) + overRate * Math.max(0, yearMiles - FIRST_BAND);
    var paid = (Math.max(0, employerPence) / 100) * yearMiles;
    var gap = Math.max(0, approved - paid);
    return gap * taxRate;
  }
  window.tripjotTaxBack = taxBack; // handy for checking in the console

  /* Self-employed (simplified expenses):
     claim    = 55p × first 10,000 + 25p above (35p from 6 April 2027), miles = weekly × 46
     taxSaved = claim × tax rate          Check: 130 a week, 20% → £3,289 claim, £658 less tax */
  function selfClaim(weeklyMiles, overRate) {
    var yearMiles = Math.max(0, weeklyMiles) * WEEKS;
    return 0.55 * Math.min(yearMiles, FIRST_BAND) + overRate * Math.max(0, yearMiles - FIRST_BAND);
  }
  window.tripjotSelfClaim = selfClaim;

  function formatPounds(x) {
    var rounded = x >= 100 ? Math.round(x / 10) * 10 : Math.round(x);
    return "£" + rounded.toLocaleString("en-GB");
  }

  /* Pleasant count-up of the result (skipped if the visitor prefers less motion) */
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function countTo(el, target) {
    var from = parseFloat(el.getAttribute("data-value") || "0");
    el.setAttribute("data-value", String(target));
    if (reduceMotion || !window.requestAnimationFrame || Math.abs(target - from) < 1) { el.textContent = formatPounds(target); return; }
    var start = null, dur = 450;
    if (el._raf) cancelAnimationFrame(el._raf);
    function step(t) {
      if (start === null) start = t;
      var k = Math.min(1, (t - start) / dur);
      var e = 1 - Math.pow(1 - k, 3);
      el.textContent = formatPounds(from + (target - from) * e);
      if (k < 1) el._raf = requestAnimationFrame(step);
    }
    el._raf = requestAnimationFrame(step);
    // safety net: always land on the exact number, even if animation frames are paused
    clearTimeout(el._done);
    el._done = setTimeout(function () { if (el._raf) cancelAnimationFrame(el._raf); el.textContent = formatPounds(target); }, dur + 80);
  }

  var calc = document.getElementById("calc");
  if (calc) {
    var milesEl = document.getElementById("miles");
    var penceEl = document.getElementById("pence");
    var resultEl = document.getElementById("calc-result");
    var noneEl = document.getElementById("calc-none");
    var overRate = overRateFor(new Date());
    document.querySelectorAll(".over-rate").forEach(function (el) { el.textContent = Math.round(overRate * 100) + "p"; });
    var penceField = document.getElementById("pence-field");
    var selfBox = document.getElementById("calc-self");
    var selfClaimEl = document.getElementById("self-claim");
    var selfTaxEl = document.getElementById("self-tax");
    var fineEmployed = document.getElementById("fine-employed");
    var fineSelf = document.getElementById("fine-self");
    var used = false;

    function num(el) {
      var v = parseFloat(String(el.value).replace(",", "."));
      return isFinite(v) ? v : 0;
    }

    function update() {
      var rateEl = calc.querySelector('input[name="rate"]:checked');
      var rate = rateEl ? parseFloat(rateEl.value) : 0.2;
      var modeEl = calc.querySelector('input[name="mode"]:checked');
      var self = modeEl && modeEl.value === "self";
      penceField.hidden = self;
      fineEmployed.hidden = self;
      fineSelf.hidden = !self;
      selfBox.hidden = !self;
      if (self) {
        resultEl.hidden = true;
        noneEl.hidden = true;
        var claim = selfClaim(num(milesEl), overRate);
        countTo(selfClaimEl, claim);
        selfTaxEl.textContent = formatPounds(claim * rate);
        return;
      }
      var x = taxBack(num(milesEl), num(penceEl), rate, overRate);
      if (x < 1) {
        resultEl.hidden = true;
        noneEl.hidden = false;
      } else {
        resultEl.hidden = false;
        noneEl.hidden = true;
        countTo(resultEl.querySelector("strong"), x);
      }
    }

    calc.addEventListener("input", function () {
      update();
      if (!used) { used = true; track("calculator_used"); }
    });
    calc.addEventListener("submit", function (e) { e.preventDefault(); });
    // "Work out my tax back" / "See what my miles are worth" links open the right tab
    document.querySelectorAll("[data-calc-mode]").forEach(function (a) {
      a.addEventListener("click", function () {
        var r = document.getElementById(a.getAttribute("data-calc-mode") === "self" ? "mode-self" : "mode-employed");
        if (r) { r.checked = true; update(); }
      });
    });
    update();
  }

  /* ---------- Soft entrance on scroll ---------- */
  if ("IntersectionObserver" in window) {
    document.documentElement.classList.add("js");
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { var t = en.target; t.classList.add("in"); io.unobserve(t); setTimeout(function () { t.style.transitionDelay = ""; }, 1200); } });
    }, { rootMargin: "0px 0px -8% 0px" });
    var revealEls = document.querySelectorAll(".section .card, .steps li, .why li, .faq details, .offer, .section h2");
    revealEls.forEach(function (el, i) {
      el.classList.add("reveal");
      el.style.transitionDelay = (i % 4) * 70 + "ms";
      io.observe(el);
    });
    // safety net: if the observer is slow, reveal anything already on screen when the visitor scrolls
    var check = function () {
      revealEls.forEach(function (el) {
        if (!el.classList.contains("in") && el.getBoundingClientRect().top < window.innerHeight) el.classList.add("in");
      });
    };
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("load", check);
    window.addEventListener("hashchange", check);
  }

  /* ---------- Floating glass button (phones) ----------
     Shows once the top of the page has scrolled away, hides while the form is on screen. */
  var dock = document.getElementById("dock");
  var heroEl = document.querySelector(".hero");
  var listEl = document.getElementById("feedback");
  if (dock && heroEl && listEl && "IntersectionObserver" in window) {
    var heroVisible = true, listVisible = false;
    var dockBtn = dock.querySelector("a");
    var refresh = function () {
      var show = !heroVisible && !listVisible;
      dock.classList.toggle("show", show);
      dock.setAttribute("aria-hidden", show ? "false" : "true");
      if (dockBtn) dockBtn.tabIndex = show ? 0 : -1;
    };
    new IntersectionObserver(function (e) { heroVisible = e[0].isIntersecting; refresh(); }, { rootMargin: "-200px 0px 0px 0px" }).observe(heroEl);
    new IntersectionObserver(function (e) { listVisible = e[0].isIntersecting; refresh(); }, { rootMargin: "0px 0px -20% 0px" }).observe(listEl);
    refresh();
  }

  /* ---------- App preview video (top of the page) ----------
     Muted loop, like a GIF. Plays only while on screen; with "reduce motion" it shows the still picture. */
  var promo = document.getElementById("promo-video");
  if (promo) {
    var calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (calm || !("IntersectionObserver" in window)) {
      promo.removeAttribute("loop");
      promo.preload = "none";
    } else {
      new IntersectionObserver(function (e) {
        if (e[0].isIntersecting) { var pr = promo.play(); if (pr && pr.catch) pr.catch(function () {}); }
        else promo.pause();
      }, { threshold: 0.2 }).observe(promo);
    }
  }

  /* ---------- Feedback form ----------
     Checks the fields and sends them to Netlify Forms ("feedback").
     On localhost it only pretends to send (test mode). */
  var form = document.getElementById("feedback-form");
  if (!form) return;
  var msg = document.getElementById("message");
  var email = document.getElementById("fb-email");
  var btn = document.getElementById("fb-submit");
  var thanks = document.getElementById("fb-thanks");
  var err = {
    kind: document.getElementById("kind-error"),
    message: document.getElementById("message-error"),
    email: document.getElementById("fb-email-error"),
    form: document.getElementById("fb-form-error")
  };
  function validEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v); }
  function done() { form.hidden = true; thanks.hidden = false; thanks.focus(); }

  form.querySelectorAll('input[name="kind"]').forEach(function (r) {
    r.addEventListener("change", function () { err.kind.hidden = true; });
  });
  msg.addEventListener("input", function () { if (msg.value.trim()) { err.message.hidden = true; msg.removeAttribute("aria-invalid"); } });
  email.addEventListener("input", function () { if (!email.value.trim() || validEmail(email.value.trim())) err.email.hidden = true; });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    err.form.hidden = err.kind.hidden = err.message.hidden = err.email.hidden = true;
    msg.removeAttribute("aria-invalid");
    var kindEl = form.querySelector('input[name="kind"]:checked');
    var ok = true, first = null;
    if (!kindEl) { err.kind.hidden = false; ok = false; first = first || form.querySelector('input[name="kind"]'); }
    if (msg.value.trim().length < 2) { err.message.hidden = false; msg.setAttribute("aria-invalid", "true"); ok = false; first = first || msg; }
    var em = email.value.trim();
    if (em && !validEmail(em)) { err.email.hidden = false; ok = false; first = first || email; }
    if (!ok) { first.focus(); return; }

    if (document.getElementById("company").value) { done(); return; } // spam bot

    var data = new FormData(form);
    data.delete("company");
    data.set("message", msg.value.trim());
    data.set("email", em);
    data.set("sent_at", new Date().toISOString());
    data.set("page", window.location.pathname + window.location.search);

    var endpoint = cfg.formEndpoint || "";
    if (endpoint === "auto") {
      var host = window.location.hostname;
      var local = window.location.protocol === "file:" || host === "" || host === "localhost" ||
        host === "127.0.0.1" || /\.(local|localhost|test)$/.test(host);
      endpoint = local ? "" : "/";
    }
    if (!endpoint) {
      console.warn("[feedback] Test mode — nothing sent. Would send:", Object.fromEntries(data));
      track("feedback_sent", { kind: kindEl.value });
      done();
      return;
    }
    btn.disabled = true;
    btn.textContent = "Sending…";
    fetch(endpoint, {
      method: "POST",
      body: new URLSearchParams(data).toString(),
      headers: { "Content-Type": "application/x-www-form-urlencoded" }
    })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        track("feedback_sent", { kind: kindEl.value });
        done();
      })
      .catch(function () {
        err.form.hidden = false;
        btn.disabled = false;
        btn.textContent = "Send";
      });
  });
})();
