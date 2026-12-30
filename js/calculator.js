// Scientific calculator: tokenizer + recursive-descent parser + keypad wiring.
// Loaded only by calculator.html.

(function () {
  "use strict";

  const exprEl = document.getElementById("expression");
  const resultEl = document.getElementById("result");
  const degBtn = document.getElementById("degBtn");
  const radBtn = document.getElementById("radBtn");
  const angleLabel = document.getElementById("angleLabel");

  let expression = "";
  let degrees = true;
  let lastAnswer = null;
  let justEvaluated = false;

  // ---------- factorial ----------
  function factorial(n) {
    if (!Number.isFinite(n) || n < 0 || Math.floor(n) !== n) return NaN;
    if (n > 170) return Infinity;
    let out = 1;
    for (let i = 2; i <= n; i++) out *= i;
    return out;
  }

  // ---------- angle helpers ----------
  function toRad(x) { return degrees ? x * Math.PI / 180 : x; }
  function fromRad(x) { return degrees ? x * 180 / Math.PI : x; }

  // ---------- tokenizer ----------
  // Turns the display string into tokens. Handles implicit multiplication
  // such as 2pi, 3(4+1), (2)(3), and 2sin(30).
  function tokenize(src) {
    const tokens = [];
    let i = 0;

    const isDigit = c => c >= "0" && c <= "9";
    const isLetter = c => /[a-zA-Z]/.test(c);

    while (i < src.length) {
      const c = src[i];

      if (c === " " || c === "\t") { i++; continue; }

      if (isDigit(c) || c === ".") {
        let num = "";
        while (i < src.length && (isDigit(src[i]) || src[i] === ".")) {
          num += src[i++];
        }
        // Scientific notation, e.g. 1.5e+21, but only when digits follow,
        // so that "2e" still means 2 * Euler's number.
        if (src[i] === "e" || src[i] === "E") {
          let j = i + 1;
          if (src[j] === "+" || src[j] === "-") j++;
          if (j < src.length && isDigit(src[j])) {
            num += "e";
            i = j;
            while (i < src.length && isDigit(src[i])) num += src[i++];
          }
        }
        if ((num.match(/\./g) || []).length > 1) throw new Error("Bad number");
        if (num === "." || num === "") throw new Error("Bad number");
        tokens.push({ type: "num", value: parseFloat(num) });
        continue;
      }

      if (isLetter(c)) {
        let word = "";
        while (i < src.length && isLetter(src[i])) word += src[i++];
        const lower = word.toLowerCase();
        const funcs = ["sin", "cos", "tan", "asin", "acos", "atan",
                       "log", "ln", "sqrt", "cbrt", "exp", "abs"];
        if (funcs.includes(lower)) {
          tokens.push({ type: "func", value: lower });
        } else if (lower === "pi") {
          tokens.push({ type: "num", value: Math.PI });
        } else if (lower === "e") {
          tokens.push({ type: "num", value: Math.E });
        } else if (lower === "ans") {
          if (lastAnswer === null) throw new Error("No previous answer");
          tokens.push({ type: "num", value: lastAnswer });
        } else {
          throw new Error("Unknown name: " + word);
        }
        continue;
      }

      if (c === "\u2212") { tokens.push({ type: "op", value: "-" }); i++; continue; }
      if (c === "\u00d7") { tokens.push({ type: "op", value: "*" }); i++; continue; }
      if (c === "\u00f7") { tokens.push({ type: "op", value: "/" }); i++; continue; }

      if ("+-*/^%!()".includes(c)) {
        tokens.push({ type: "op", value: c });
        i++;
        continue;
      }

      throw new Error("Unexpected character: " + c);
    }

    // Insert implicit multiplication.
    const out = [];
    for (let k = 0; k < tokens.length; k++) {
      const prev = out[out.length - 1];
      const cur = tokens[k];
      if (prev) {
        // A value ends with a number, a closing paren, or a factorial.
        const prevEndsValue =
          prev.type === "num" ||
          (prev.type === "op" && (prev.value === ")" || prev.value === "!"));
        // A value starts with a number, a function name, or an opening paren.
        // ("pi" is tokenized as type "num", so it is already covered above.)
        const curStartsValue =
          cur.type === "num" || cur.type === "func" ||
          (cur.type === "op" && cur.value === "(");
        if (prevEndsValue && curStartsValue) out.push({ type: "op", value: "*" });
      }
      out.push(cur);
    }
    return out;
  }
  // ---------- parser / evaluator (recursive descent) ----------
  function evaluate(tokens) {
    let pos = 0;

    const peek = () => tokens[pos];
    const eat = op => {
      const t = tokens[pos];
      if (!t || t.type !== "op" || t.value !== op) {
        throw new Error("Expected " + op);
      }
      pos++;
      return t;
    };

    // expression := term (("+"|"-") term)*
    function parseExpression() {
      let value = parseTerm();
      while (true) {
        const t = peek();
        if (t && t.type === "op" && (t.value === "+" || t.value === "-")) {
          pos++;
          const rhs = parseTerm();
          value = t.value === "+" ? value + rhs : value - rhs;
        } else break;
      }
      return value;
    }

    // term := unary (("*"|"/") unary)*
    function parseTerm() {
      let value = parseUnary();
      while (true) {
        const t = peek();
        if (t && t.type === "op" && (t.value === "*" || t.value === "/")) {
          pos++;
          const rhs = parseUnary();
          value = t.value === "*" ? value * rhs : value / rhs;
        } else break;
      }
      return value;
    }

    // unary := ("+"|"-") unary | power
    function parseUnary() {
      const t = peek();
      if (t && t.type === "op" && (t.value === "+" || t.value === "-")) {
        pos++;
        const v = parseUnary();
        return t.value === "-" ? -v : v;
      }
      return parsePower();
    }

    // power := postfix ("^" unary)?   (right associative, -2^2 = -(2^2))
    function parsePower() {
      const base = parsePostfix();
      const t = peek();
      if (t && t.type === "op" && t.value === "^") {
        pos++;
        const exponent = parseUnary();
        return Math.pow(base, exponent);
      }
      return base;
    }

    // postfix := primary ("!"|"%")*
    // Percent is postfix, so "50%" is 0.5 and "200*50%" is 100.
    function parsePostfix() {
      let value = parsePrimary();
      while (true) {
        const t = peek();
        if (t && t.type === "op" && t.value === "!") {
          pos++;
          value = factorial(value);
        } else if (t && t.type === "op" && t.value === "%") {
          pos++;
          value = value / 100;
        } else break;
      }
      return value;
    }

    function parsePrimary() {
      const t = peek();
      if (!t) throw new Error("Unexpected end of expression");

      if (t.type === "num") { pos++; return t.value; }

      if (t.type === "func") {
        pos++;
        eat("(");
        const arg = parseExpression();
        eat(")");
        return applyFunction(t.value, arg);
      }

      if (t.type === "op" && t.value === "(") {
        pos++;
        const value = parseExpression();
        eat(")");
        return value;
      }

      throw new Error("Unexpected token");
    }

    function applyFunction(name, arg) {
      switch (name) {
        case "sin":  return Math.sin(toRad(arg));
        case "cos":  return Math.cos(toRad(arg));
        case "tan":  return Math.tan(toRad(arg));
        case "asin":
          if (arg < -1 || arg > 1) throw new Error("sin\u207b\u00b9 needs -1..1");
          return fromRad(Math.asin(arg));
        case "acos":
          if (arg < -1 || arg > 1) throw new Error("cos\u207b\u00b9 needs -1..1");
          return fromRad(Math.acos(arg));
        case "atan": return fromRad(Math.atan(arg));
        case "log":
          if (arg <= 0) throw new Error("log needs a positive number");
          return Math.log10(arg);
        case "ln":
          if (arg <= 0) throw new Error("ln needs a positive number");
          return Math.log(arg);
        case "sqrt":
          if (arg < 0) throw new Error("\u221a needs a non-negative number");
          return Math.sqrt(arg);
        case "cbrt": return Math.cbrt(arg);
        case "exp":  return Math.exp(arg);
        case "abs":  return Math.abs(arg);
        default: throw new Error("Unknown function: " + name);
      }
    }

    const value = parseExpression();
    if (pos !== tokens.length) throw new Error("Extra input");
    return value;
  }

  // ---------- formatting ----------
  function format(value) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      if (Number.isNaN(value)) return "Not a number";
      return value > 0 ? "Infinity" : "-Infinity";
    }
    if (value === 0) return "0";

    const abs = Math.abs(value);
    if (abs >= 1e15 || abs < 1e-9) {
      return value.toExponential(10).replace(/(\.\d*?)0+e/, "$1e").replace(/\.e/, "e");
    }

    // Round away floating point noise, then trim trailing zeros.
    let text = value.toPrecision(15);
    if (text.indexOf(".") !== -1) text = text.replace(/0+$/, "").replace(/\.$/, "");
    return text;
  }

  // ---------- display ----------
  function render() {
    exprEl.textContent = expression || " ";
    if (expression === "") {
      resultEl.textContent = lastAnswer !== null ? format(lastAnswer) : "0";
    }
    resultEl.classList.remove("error");
  }

  function showError(message) {
    resultEl.textContent = message;
    resultEl.classList.add("error");
  }

  function insert(text) {
    if (justEvaluated) {
      // Starting fresh after "=", unless the user pressed an operator.
      const continues = /^[+\-*/^%!)]$/.test(text);
      if (!continues) expression = "";
      justEvaluated = false;
    }
    expression += text;
    render();
  }

  function clearAll() {
    expression = "";
    justEvaluated = false;
    resultEl.textContent = lastAnswer !== null ? format(lastAnswer) : "0";
    resultEl.classList.remove("error");
    exprEl.textContent = " ";
  }

  function backspace() {
    expression = expression.slice(0, -1);
    render();
  }

  function negate() {
    // Toggle the sign of the number currently being typed.
    const wasResult = justEvaluated;
    justEvaluated = false;

    const match = expression.match(/(\d+\.?\d*(?:e[+-]?\d+)?)$/);
    if (!match) {
      expression = expression === "" ? "-" : "-(" + expression + ")";
      render();
      if (wasResult) resultEl.textContent = expression;
      return;
    }
    const start = expression.length - match[0].length;
    const before = expression.slice(0, start);
    if (before.endsWith("-")) {
      expression = before.slice(0, -1) + match[0];
    } else {
      expression = before + "-" + match[0];
    }
    render();
    if (wasResult) resultEl.textContent = expression;
  }

  function useAnswer() {
    if (lastAnswer === null) { showError("No previous answer"); return; }
    insert(format(lastAnswer));
  }

  function equals() {
    if (expression === "") return;
    try {
      const value = evaluate(tokenize(expression));
      lastAnswer = value;
      const shown = expression;
      exprEl.textContent = shown + " =";
      expression = format(value);
      resultEl.textContent = expression;
      resultEl.classList.remove("error");
      justEvaluated = true;
    } catch (err) {
      showError(err.message || "Error");
    }
  }

  function setDegrees(next) {
    degrees = next;
    degBtn.setAttribute("aria-pressed", String(degrees));
    radBtn.setAttribute("aria-pressed", String(!degrees));
    angleLabel.textContent = degrees ? "Angles in degrees" : "Angles in radians";
  }

  // ---------- wiring ----------
  // Listen on the whole calculator: AC lives in the mode bar, outside #keys.
  document.querySelector(".calculator").addEventListener("click", function (event) {
    const button = event.target.closest("button");
    if (!button) return;

    const insertText = button.dataset.insert;
    if (insertText !== undefined) { insert(insertText); return; }

    switch (button.dataset.action) {
      case "clear-all": clearAll(); break;
      case "backspace": backspace(); break;
      case "equals": equals(); break;
      case "negate": negate(); break;
      case "ans": useAnswer(); break;
    }
  });

  degBtn.addEventListener("click", () => setDegrees(true));
  radBtn.addEventListener("click", () => setDegrees(false));

  document.addEventListener("keydown", function (event) {
    const key = event.key;

    if (key === "Enter" || key === "=") { event.preventDefault(); equals(); return; }
    if (key === "Escape") { event.preventDefault(); clearAll(); return; }
    if (key === "Backspace") { event.preventDefault(); backspace(); return; }
    if (key.toLowerCase() === "d" && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault(); setDegrees(!degrees); return;
    }

    if (/^[0-9]$/.test(key)) { insert(key); return; }
    if (key === ".") { insert("."); return; }
    if (key === "+" || key === "-" || key === "*" || key === "/" || key === "^" ||
        key === "(" || key === ")" || key === "%" || key === "!") {
      insert(key);
      return;
    }
  });

  render();
})();
