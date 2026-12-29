const express = require("express");
const cors = require("cors");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "../frontend")));

const users = {
  demo: {
    passwordHash: null,
    balance: 1000,
    bets: [],
    transactions: [
      {
        id: "TX-INIT",
        type: "deposit",
        amount: 1000,
        note: "Initial demo balance",
        createdAt: new Date().toISOString()
      }
    ]
  }
};

function hashPassword(password) {
  return crypto.createHash("sha256").update(String(password)).digest("hex");
}

function ensureUser(username) {
  const clean = String(username || "demo").trim().toLowerCase() || "demo";
  if (!users[clean]) {
    users[clean] = {
      passwordHash: null,
      balance: 1000,
      bets: [],
      transactions: [
        {
          id: `TX-${Date.now().toString(36).toUpperCase()}`,
          type: "deposit",
          amount: 1000,
          note: "Demo welcome balance",
          createdAt: new Date().toISOString()
        }
      ]
    };
  }
  return { clean, user: users[clean] };
}

let catalogVersion = 1;
const catalog = {
  Sports: [
    {
      id: "epl-ars-che",
      name: "Arsenal vs Chelsea",
      mode: "odds",
      odds: { "1": 2.1, X: 3.4, "2": 3.2 }
    },
    {
      id: "lal-rma-bar",
      name: "Real Madrid vs Barcelona",
      mode: "odds",
      odds: { "1": 2.35, X: 3.5, "2": 2.85 }
    }
  ],
  Live: [
    {
      id: "live-eth-ken",
      name: "Ethiopia vs Kenya (LIVE)",
      mode: "odds",
      odds: { "1": 1.95, X: 3.1, "2": 3.8 }
    }
  ],
  "1xGames": [
    { id: "g-crash", name: "Crash", mode: "crash", coeff: "MAX COEFF X1782", tag: "BEST" },
    { id: "g-sevens", name: "Merry Sevens", mode: "crash", coeff: "MAX COEFF X3000", tag: "BEST" },
    { id: "g-santa", name: "Santa's Gift Ride", mode: "crash", coeff: "MAX COEFF X500", tag: "DEMO" },
    { id: "g-hot", name: "Burning Hot", mode: "crash", coeff: "MAX COEFF X3000", tag: "BEST" },
    { id: "g-uo7", name: "Under and Over 7", mode: "crash", coeff: "MAX COEFF X5.8", tag: "BEST" },
    { id: "g-21", name: "21", mode: "crash", coeff: "MAX COEFF X2", tag: "BEST" },
    { id: "g-mines", name: "Mines 5x5", mode: "crash", coeff: "MAX COEFF X5000", tag: "BEST" },
    { id: "g-aviator", name: "Aviator Jet", mode: "crash", coeff: "MAX COEFF X2000", tag: "BEST" }
  ]
};

function tickOdds(boost = 1) {
  catalogVersion += 1;
  for (const group of Object.values(catalog)) {
    for (const item of group) {
      if (item.mode !== "odds" || !item.odds) continue;
      for (const k of Object.keys(item.odds)) {
        const delta = (Math.random() - 0.48) * 0.14;
        const next = Math.max(1.15, (item.odds[k] + delta) * boost);
        item.odds[k] = Number(Math.min(15, next).toFixed(2));
      }
    }
  }
}

setInterval(() => tickOdds(1), 3000);

app.get("/api/catalog", (req, res) => {
  res.json({ version: catalogVersion, categories: catalog });
});

app.post("/api/odds/tick", (req, res) => {
  const boost = Number(req.body?.boost) || 1.1;
  tickOdds(Math.min(3, Math.max(0.8, boost)));
  res.json({ version: catalogVersion, categories: catalog });
});

app.post("/api/auth/register", (req, res) => {
  const username = String(req.body?.username || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  if (!username || password.length < 3) {
    return res.status(400).json({ error: "Username and password (3+ chars) required." });
  }
  if (users[username] && users[username].passwordHash) {
    return res.status(409).json({ error: "User already exists." });
  }
  users[username] = {
    passwordHash: hashPassword(password),
    balance: 1000,
    bets: [],
    transactions: [
      {
        id: `TX-${Date.now().toString(36).toUpperCase()}`,
        type: "deposit",
        amount: 1000,
        note: "Registered welcome balance",
        createdAt: new Date().toISOString()
      }
    ]
  };
  res.json({ username, balance: users[username].balance });
});

app.post("/api/auth/login", (req, res) => {
  const username = String(req.body?.username || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  const u = users[username];
  if (!u || !u.passwordHash || u.passwordHash !== hashPassword(password)) {
    return res.status(401).json({ error: "Invalid credentials." });
  }
  res.json({ username, balance: u.balance });
});

app.get("/api/wallet/:username", (req, res) => {
  const { clean, user } = ensureUser(req.params.username);
  res.json({ username: clean, balance: Number(user.balance.toFixed(2)) });
});

app.post("/api/wallet/deposit", (req, res) => {
  const { clean, user } = ensureUser(req.body?.username);
  const amount = Number(req.body?.amount || 0);
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: "Invalid amount." });
  }
  user.balance = Number((user.balance + amount).toFixed(2));
  user.transactions.unshift({
    id: `TX-${Date.now().toString(36).toUpperCase()}`,
    type: "deposit",
    amount,
    note: String(req.body?.method || "Deposit"),
    createdAt: new Date().toISOString()
  });
  res.json({ username: clean, balance: user.balance });
});

app.post("/api/wallet/withdraw", (req, res) => {
  const { clean, user } = ensureUser(req.body?.username);
  const amount = Number(req.body?.amount || 0);
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: "Invalid amount." });
  }
  const fee = Number((amount * 0.02).toFixed(2));
  const totalDeduct = Number((amount + fee).toFixed(2));
  if (user.balance < totalDeduct) {
    return res.status(400).json({ error: "Insufficient balance (including 2% fee)." });
  }
  user.balance = Number((user.balance - totalDeduct).toFixed(2));
  user.transactions.unshift({
    id: `TX-${Date.now().toString(36).toUpperCase()}`,
    type: "withdraw",
    amount: -totalDeduct,
    note: `${req.body?.method || "Withdraw"} to ${req.body?.destination || "Account"} (fee ${fee})`,
    createdAt: new Date().toISOString()
  });
  res.json({ username: clean, balance: user.balance, fee });
});

app.post("/api/bets", (req, res) => {
  const { clean, user } = ensureUser(req.body?.username);
  const stake = Number(req.body?.stake || 0);
  const selections = Array.isArray(req.body?.selections) ? req.body.selections : [];
  if (!Number.isFinite(stake) || stake <= 0 || selections.length === 0) {
    return res.status(400).json({ error: "Stake and selections are required." });
  }
  if (user.balance < stake) {
    return res.status(400).json({ error: "Insufficient balance." });
  }
  const totalOdds = selections.reduce((acc, s) => acc * (Number(s.odd) || 1), 1);
  const potentialWin = Number((stake * totalOdds).toFixed(2));
  user.balance = Number((user.balance - stake).toFixed(2));
  const bet = {
    id: `BET-${Date.now().toString(36).toUpperCase()}`,
    stake,
    totalOdds: Number(totalOdds.toFixed(2)),
    potentialWin,
    status: "ACCEPTED",
    selections,
    createdAt: new Date().toISOString()
  };
  user.bets.unshift(bet);
  user.transactions.unshift({
    id: `TX-${Date.now().toString(36).toUpperCase()}`,
    type: "bet",
    amount: -stake,
    note: bet.id,
    createdAt: new Date().toISOString()
  });
  res.json({ balance: user.balance, bet });
});

app.get("/api/bets/:username", (req, res) => {
  const { user } = ensureUser(req.params.username);
  res.json(user.bets);
});

app.get("/api/transactions/:username", (req, res) => {
  const { user } = ensureUser(req.params.username);
  res.json(user.transactions);
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "../frontend/index.html"));
});

app.listen(PORT, () => {
  console.log(`HabeshaBet running on port ${PORT}`);
});
