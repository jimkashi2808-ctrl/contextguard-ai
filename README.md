# 🛡️ ContextGuard AI
### Turn Scattered Knowledge into Trusted Decisions.

**ContextGuard AI** is an AI-powered knowledge intelligence application built using **Atlassian Forge** and integrated directly into Confluence.

It helps teams identify conflicting information, detect outdated documentation, understand the health of their project knowledge, and get reliable answers from scattered documentation — all in one place.

Instead of manually searching through multiple Confluence pages, teams can use ContextGuard AI to understand what their documentation says and where information needs attention.

---

## 🚀 The Problem

In large projects, important information is often scattered across multiple Confluence pages and documentation.

This creates several problems:

- Different pages may contain conflicting information.
- Old documentation may remain unnoticed.
- Teams waste time searching for reliable answers.
- Developers may unknowingly follow outdated instructions.
- Important knowledge becomes difficult to maintain as projects grow.

**ContextGuard AI aims to solve this problem by making project documentation searchable, verifiable, and actionable.**

---

## ✨ Features

### 1. Knowledge Health Dashboard
- Reads all pages in a Confluence space.
- Provides an overview of documentation health.
- Displays a knowledge-health score.
- Includes a donut chart and page status table.

### 2. Conflict Detection
Automatically identifies potentially conflicting information across different pages, including:

- Different dates and weekdays.
- Different deployment tools.
- Different software versions.
- Different numerical values and limits.

### 3. Outdated Information Detection
Identifies potentially outdated documentation using indicators such as:

- Older years.
- Outdated Node.js versions.
- Old modification dates.
- Deprecated or obsolete references.

### 4. Evidence-Based Findings
Every detected finding includes:
- Exact text quotes from the source documents.
- Links to the original Confluence pages.
- Explanations of the detected differences.

This allows users to verify findings instead of blindly trusting the application.

### 5. Ask ContextGuard — RAG Question Answering

Ask questions about your project documentation using a Retrieval-Augmented Generation (RAG) approach.

**Key capabilities:**
- Retrieves relevant content from Confluence pages.
- Generates answers grounded in available documentation.
- Provides source links for verification.
- Warns users when sources disagree or appear outdated.
- Prefers non-outdated sources when information conflicts.
- Responds with "not found in your docs" when the required information is unavailable.

### 6. Suggest a Fix
- Generates AI-powered suggestions for identified documentation issues.
- Reminds users that human review is necessary when information is unclear.

### 7. AI Deep Scan
- Performs deeper AI-assisted analysis.
- Requires findings to include quotes from both pages.
- Verifies findings against the actual source page text.

### 8. Jira Integration
- Allows users to link findings with Jira tickets.
- Checks for existing tickets to avoid creating duplicate issues.

---

## 🛠️ Tech Stack

| Technology | Purpose |
|---|---|
| Atlassian Forge | App platform and Confluence integration |
| JavaScript | Application logic |
| React | Frontend interface |
| @forge/react | Atlassian UI components |
| @forge/bridge | Frontend-to-backend communication |
| Forge Resolver | Backend operations |
| Confluence REST APIs | Retrieving documentation |
| Gemini API | AI-powered features |
| RAG | Document-grounded question answering |
| Jira | Issue tracking integration |

---

## ⚙️ How It Works

The application follows a documentation analysis workflow:

1. **Data Retrieval:** Fetches pages from the selected Confluence space.
2. **Text Processing:** Converts page content into readable text.
3. **Chunking:** Divides documentation into smaller sections.
4. **Rule-Based Analysis:** Identifies possible conflicts and outdated information.
5. **Knowledge Health:** Summarises the status of the documentation.
6. **Retrieval-Augmented Generation:** Retrieves relevant chunks to answer user questions.
7. **Evidence Verification:** Displays source links and quotes so users can check the results.
8. **Action:** Helps users suggest fixes and connect findings to Jira tickets.

---

## 🧪 Example Demonstration

Consider a Confluence space containing four pages:

| Page | Information |
|---|---|
| Deployment Process | Friday, Jenkins, two reviewers |
| Release Checklist | Tuesday, GitHub Actions, one reviewer |
| API Guide | 100 requests/minute, Node.js 14, updated in 2021 |
| Developer FAQ | 500 requests/minute, Node.js 22 |

ContextGuard AI identifies potential inconsistencies between these pages.

**Ask ContextGuard:**

Question:
`How many API requests can I make per minute?`

Expected response:
`500 requests per minute`

The application warns that the API Guide contains outdated information and provides links to the relevant sources.

Another question:

`What is our vacation policy?`

Response:
`Not found in your docs.`

ContextGuard AI avoids inventing information that is not available in the documentation.

---

## 📦 Installation and Setup

### Prerequisites

- Node.js
- npm
- Atlassian account with access to a Confluence site
- Atlassian Forge CLI
- Google Gemini API key for AI-powered features

### Step 1: Clone the repository

```bash
git clone https://github.com/jimkashi2808-ctrl/contextguard-ai.git
cd contextguard-ai
```

### Step 2: Install dependencies

```bash
npm install
```

### Step 3: Log in to Forge

```bash
forge login
```

### Step 4: Configure the Gemini API key

Store your API key as an encrypted Forge environment variable:

```bash
forge variables set --encrypt GEMINI_API_KEY
```

Enter your API key when prompted. Never commit API keys or expose them in frontend code.

### Step 5: Deploy the application

```bash
forge deploy
```

### Step 6: Install the application

```bash
forge install
```

Follow the prompts to select your Atlassian site and Confluence product.

---

## 🔒 Security and Reliability

- API credentials should be stored securely using encrypted Forge environment variables.
- Findings include source evidence to support verification.
- The question-answering feature is designed to use retrieved documentation rather than unsupported assumptions.
- Human review remains important when documentation is unclear or conflicting.

---

## 🎯 Future Vision

ContextGuard AI aims to make project knowledge proactive rather than reactive.

Future improvements include:

- More advanced conflict detection.
- Better AI-powered explanations.
- Proactive documentation alerts.
- Improved recommendations for resolving knowledge gaps.
- Deeper integration across the Atlassian ecosystem.

---

## 🏆 Hackathon

**Built for Atlassian Codegeist 2026**

ContextGuard AI is a project exploring how AI and the Atlassian ecosystem can work together to make project knowledge more reliable and actionable.

---

## 👩‍💻 Author

**Kashish**

Solo Developer | B.Tech Computer Science Engineering Student

GitHub: [jimkashi2808-ctrl](https://github.com/jimkashi2808-ctrl)

---

### 💡 Our Vision

*Turn scattered knowledge into trusted decisions.*
