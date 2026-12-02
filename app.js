// MarketLens frontend: sends the question to /ask and shows the answer.

const questionBox = document.getElementById("question");
const yearSelect = document.getElementById("year");
const sendButton = document.getElementById("send");
const statusBox = document.getElementById("status");
const resultBox = document.getElementById("result");
const answerBox = document.getElementById("answer");
const sourcesBox = document.getElementById("sources");
const chips = document.querySelectorAll("#companies .chip");
const offlineNote = document.getElementById("offline-note");

// Where the program lives (see config.js). "" = same address as this page.
const API = (window.MARKETLENS_API || "").replace(/\/+$/, "");

let selectedTicker = "";   // "" means any company


// ---------- company buttons ----------
function selectTicker(ticker) {
  selectedTicker = ticker;
  chips.forEach(chip => {
    chip.classList.toggle("active", chip.dataset.ticker === ticker);
  });
}

chips.forEach(chip => {
  chip.addEventListener("click", () => selectTicker(chip.dataset.ticker));
});


// ---------- example questions ----------
document.querySelectorAll(".example").forEach(button => {
  button.addEventListener("click", () => {
    questionBox.value = button.dataset.q;
    selectTicker(button.dataset.ticker);
    yearSelect.value = button.dataset.year;
    questionBox.focus();
  });
});


// ---------- server status ----------
async function checkStatus() {
  try {
    const response = await fetch(`${API}/health`);
    if (!response.ok) throw new Error("bad status");
    statusBox.textContent = "Ready";
    statusBox.className = "ok";
    offlineNote.hidden = true;
  } catch (error) {
    statusBox.textContent = "Assistant offline";
    statusBox.className = "bad";
    offlineNote.hidden = false;
  }
}


// ---------- ask ----------
function showError(message) {
  resultBox.hidden = false;
  answerBox.textContent = message;
  answerBox.classList.add("error");
  sourcesBox.textContent = "";
}

function showAnswer(data) {
  resultBox.hidden = false;
  answerBox.classList.remove("error");
  answerBox.textContent = data.answer;

  sourcesBox.textContent = "";
  if (data.sources && data.sources.length > 0) {
    const title = document.createElement("h3");
    title.textContent = "SOURCES";
    const list = document.createElement("ol");
    data.sources.forEach(s => {
      const item = document.createElement("li");
      if (s.kind === "numbers") {
        item.textContent =
          `Numbers: PostgreSQL, table financial_facts (${s.tickers.join(", ")})`;
      } else {
        const plural = s.count === 1 ? "passage" : "passages";
        item.textContent =
          `${s.ticker} FY${s.year}, ${s.section}: ${s.count} ${plural} ` +
          `(best similarity ${s.score})`;
      }
      list.appendChild(item);
    });
    sourcesBox.appendChild(title);
    sourcesBox.appendChild(list);
  }
}

async function ask() {
  const question = questionBox.value.trim();
  if (!question) {
    questionBox.focus();
    return;
  }

  const body = {
    question: question,
    ticker: selectedTicker || null,
    year: yearSelect.value ? Number(yearSelect.value) : null,
  };

  sendButton.disabled = true;
  resultBox.hidden = false;
  answerBox.classList.remove("error");
  answerBox.textContent =
    "Thinking... the first answer can take a few minutes.";
  sourcesBox.textContent = "";

  try {
    const response = await fetch(`${API}/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    if (!response.ok) {
      showError(data.detail || "Something went wrong.");
    } else {
      showAnswer(data);
    }
  } catch (error) {
    showError("The assistant is offline right now, so there is no answer.");
    checkStatus();
  } finally {
    sendButton.disabled = false;
  }
}

sendButton.addEventListener("click", ask);
questionBox.addEventListener("keydown", event => {
  if (event.ctrlKey && event.key === "Enter") ask();
});

checkStatus();
