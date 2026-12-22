import React, { useEffect, useState } from "react";
import ForgeReconciler, {
  Text,
  Heading,
  Strong,
  Link,
  Stack,
  Inline,
  Spinner,
  Button,
  Textfield,
  SectionMessage,
  Lozenge,
  Tabs,
  TabList,
  Tab,
  TabPanel,
  DonutChart,
  DynamicTable,
} from "@forge/react";
import { invoke } from "@forge/bridge";

const TicketButton = ({ summary, description }) => {
  const [state, setState] = useState({ status: "idle" });

  const create = async () => {
    setState({ status: "loading" });
    try {
      const res = await invoke("createTicket", { summary, description });
      if (res.error) {
        setState({ status: "error", message: res.error });
      } else {
        setState({
          status: "done",
          key: res.key,
          url: res.url,
          existing: res.existing,
        });
      }
    } catch (e) {
      setState({ status: "error", message: String(e) });
    }
  };

  if (state.status === "done") {
    return (
      <Link href={state.url}>
        {state.existing
          ? `Already tracked in ${state.key}`
          : `Ticket created: ${state.key}`}
      </Link>
    );
  }

  return (
    <Stack space="space.050">
      <Button
        appearance="primary"
        onClick={create}
        isDisabled={state.status === "loading"}
      >
        {state.status === "loading" ? "Creating..." : "Create Jira ticket"}
      </Button>
      {state.status === "error" && <Text>{state.message}</Text>}
    </Stack>
  );
};

const FixButton = ({ payload }) => {
  const [state, setState] = useState({ status: "idle" });

  const run = async () => {
    setState({ status: "loading" });
    try {
      const res = await invoke("suggestFix", payload);
      if (res.error) {
        setState({ status: "error", message: res.error });
      } else {
        setState({ status: "done", text: res.text });
      }
    } catch (e) {
      setState({ status: "error", message: String(e) });
    }
  };

  if (state.status === "done") {
    return (
      <SectionMessage
        appearance="discovery"
        title="Suggested fix (AI-generated, review before using)"
      >
        <Stack space="space.100">
          {state.text
            .split("\n")
            .filter((line) => line.trim().length > 0)
            .map((line, i) => (
              <Text key={i}>{line}</Text>
            ))}
        </Stack>
      </SectionMessage>
    );
  }

  return (
    <Stack space="space.050">
      <Button onClick={run} isDisabled={state.status === "loading"}>
        {state.status === "loading" ? "Thinking..." : "Suggest a fix"}
      </Button>
      {state.status === "error" && <Text>{state.message}</Text>}
    </Stack>
  );
};
const AiScan = ({ knownPairs, outdatedTitles }) => {
  const [state, setState] = useState({ status: "idle" });

  const run = async () => {
    setState({ status: "loading" });
    try {
      const res = await invoke("aiConflictScan");
      if (res.error) {
        setState({ status: "error", message: res.error });
      } else {
        setState({ status: "done", res });
      }
    } catch (e) {
      setState({ status: "error", message: String(e) });
    }
  };

  const res = state.status === "done" ? state.res : null;
  const fresh = res
    ? res.findings.filter(
        (f) => !knownPairs.includes([f.titleA, f.titleB].sort().join("|")),
      )
    : [];

  return (
    <Stack space="space.100">
      <Heading size="medium">AI deep scan</Heading>
      <Text>
        Finds contradictions the rules can't see, such as policies that
        disagree. Every finding must quote both pages, and the quotes are
        checked against the real page text.
      </Text>
      <Button
        appearance="primary"
        onClick={run}
        isDisabled={state.status === "loading"}
      >
        {state.status === "loading"
          ? "Scanning with AI..."
          : "Run AI deep scan"}
      </Button>
      {state.status === "error" && <Text>{state.message}</Text>}

      {res && (
        <Text>
          {`Checked ${res.scanned} pages. ${res.findings.length} verified contradictions, ${fresh.length} new compared with the rule-based scan.${
            res.dropped
              ? ` ${res.dropped} AI claims were dropped because their quotes were not found in the pages.`
              : ""
          }`}
        </Text>
      )}

      {fresh.map((f, i) => (
        <SectionMessage
          key={i}
          appearance="error"
          title={`${f.titleA} vs ${f.titleB}`}
        >
          <Stack space="space.100">
            <Inline space="space.100">
              <Lozenge appearance="new" isBold>
                AI-detected
              </Lozenge>
              <Lozenge appearance="success">Quotes verified</Lozenge>
            </Inline>
            <Text>
              <Strong>Why: </Strong>
              {f.issue}
            </Text>
            <Text>
              <Strong>{f.titleA}: </Strong>
              {`“${f.quoteA}”`}
            </Text>
            <Link href={f.urlA}>{`Open ${f.titleA}`}</Link>
            <Text>
              <Strong>{f.titleB}: </Strong>
              {`“${f.quoteB}”`}
            </Text>
            <Link href={f.urlB}>{`Open ${f.titleB}`}</Link>
            <FixButton
              payload={{
                kind: "conflict",
                titleA: f.titleA,
                quoteA: f.quoteA,
                titleB: f.titleB,
                quoteB: f.quoteB,
                reasons: [f.issue],
                outdatedA: outdatedTitles.includes(f.titleA),
                outdatedB: outdatedTitles.includes(f.titleB),
              }}
            />
            <TicketButton
              summary={`Docs conflict: ${f.titleA} vs ${f.titleB}`}
              description={`ContextGuard AI deep scan found a contradiction.\n${f.issue}\n${f.titleA}: ${f.quoteA}\n${f.urlA}\n${f.titleB}: ${f.quoteB}\n${f.urlB}`}
            />
          </Stack>
        </SectionMessage>
      ))}
    </Stack>
  );
};
const AiScanV2 = ({ knownPairs, outdatedTitles }) => {
  const [state, setState] = useState({ status: "idle" });

  const run = async () => {
    setState({ status: "loading" });
    try {
      const res = await invoke("aiConflictScan");
      if (res.error) {
        setState({ status: "error", message: res.error });
      } else {
        setState({ status: "done", res });
      }
    } catch (e) {
      setState({ status: "error", message: String(e) });
    }
  };

  const res = state.status === "done" ? state.res : null;

  const groups = {};
  if (res) {
    res.findings.forEach((f) => {
      const key = [f.titleA, f.titleB].sort().join("|");
      if (!groups[key]) {
        groups[key] = { first: f, issues: [], known: knownPairs.includes(key) };
      }
      groups[key].issues.push(f.issue);
    });
  }
  const groupList = Object.values(groups);
  const newCount = groupList.filter((g) => !g.known).length;

  return (
    <Stack space="space.100">
      <Heading size="medium">AI deep scan</Heading>
      <Text>
        Finds contradictions the rules can't see, such as policies that
        disagree. Every finding must quote both pages, and the quotes are
        checked against the real page text.
      </Text>
      <Button
        appearance="primary"
        onClick={run}
        isDisabled={state.status === "loading"}
      >
        {state.status === "loading"
          ? "Scanning with AI..."
          : "Run AI deep scan"}
      </Button>
      {state.status === "error" && <Text>{state.message}</Text>}

      {res && (
        <Text>
          {`Checked ${res.scanned} pages. The AI confirmed ${groupList.length} conflicting page pairs (${newCount} not found by the rule-based scan).${
            res.dropped
              ? ` ${res.dropped} AI claims were dropped because their quotes were not found in the pages.`
              : ""
          }`}
        </Text>
      )}

      {groupList.map((g, i) => {
        const f = g.first;
        return (
          <SectionMessage
            key={i}
            appearance={g.known ? "warning" : "error"}
            title={`${f.titleA} vs ${f.titleB}`}
          >
            <Stack space="space.100">
              <Inline space="space.100">
                {g.known ? (
                  <Lozenge appearance="default">Also found by rules</Lozenge>
                ) : (
                  <Lozenge appearance="new" isBold>
                    New: found only by AI
                  </Lozenge>
                )}
                <Lozenge appearance="success">Quotes verified</Lozenge>
              </Inline>
              {g.issues.map((issue, j) => (
                <Text key={j}>{`• ${issue}`}</Text>
              ))}
              <Text>
                <Strong>{f.titleA}: </Strong>
                {`“${f.quoteA}”`}
              </Text>
              <Link href={f.urlA}>{`Open ${f.titleA}`}</Link>
              <Text>
                <Strong>{f.titleB}: </Strong>
                {`“${f.quoteB}”`}
              </Text>
              <Link href={f.urlB}>{`Open ${f.titleB}`}</Link>
              <FixButton
                payload={{
                  kind: "conflict",
                  titleA: f.titleA,
                  quoteA: f.quoteA,
                  titleB: f.titleB,
                  quoteB: f.quoteB,
                  reasons: g.issues,
                  outdatedA: outdatedTitles.includes(f.titleA),
                  outdatedB: outdatedTitles.includes(f.titleB),
                }}
              />
              {!g.known && (
                <TicketButton
                  summary={`Docs conflict: ${f.titleA} vs ${f.titleB}`}
                  description={`ContextGuard AI deep scan found a contradiction.\n${g.issues.join("\n")}\n${f.titleA}: ${f.quoteA}\n${f.urlA}\n${f.titleB}: ${f.quoteB}\n${f.urlB}`}
                />
              )}
            </Stack>
          </SectionMessage>
        );
      })}
    </Stack>
  );
};
const AskBox = () => {
  const [question, setQuestion] = useState("");
  const [state, setState] = useState({ status: "idle" });

  const ask = async () => {
    setState({ status: "loading" });
    try {
      const res = await invoke("askQuestion", { question });
      setState({ status: "done", res });
    } catch (e) {
      setState({ status: "done", res: { error: String(e) } });
    }
  };

  const res = state.status === "done" ? state.res : null;

  return (
    <Stack space="space.100">
      <Heading size="medium">Ask ContextGuard</Heading>
      <Text>
        Ask a question. The answer comes only from your documents, with sources
        and warnings.
      </Text>
      <Textfield
        placeholder="For example: How many API requests can I make per minute?"
        onChange={(e) => setQuestion(e.target.value)}
      />
      <Button
        appearance="primary"
        onClick={ask}
        isDisabled={state.status === "loading"}
      >
        {state.status === "loading" ? "Searching..." : "Ask"}
      </Button>

      {res && res.error && (
        <SectionMessage appearance="error" title="Something went wrong">
          <Text>{res.error}</Text>
        </SectionMessage>
      )}

      {res && res.notFound && (
        <SectionMessage appearance="warning" title="Not found in your docs">
          <Text>
            I couldn't find this in the documents of this space, so I won't
            guess. This may be a documentation gap.
          </Text>
        </SectionMessage>
      )}

      {res && res.answer && (
        <Stack space="space.100">
          <SectionMessage
            appearance={
              res.confidence === "high"
                ? "success"
                : res.confidence === "medium"
                  ? "warning"
                  : "error"
            }
            title={`Answer (confidence: ${res.confidence})`}
          >
            <Stack space="space.100">
              <Text>{res.answer}</Text>
              {res.note ? <Text>{res.note}</Text> : null}
              {res.aiAnswer ? (
                <Text>{`AI explanation: ${res.aiAnswer}`}</Text>
              ) : null}
              {res.aiError ? <Text>{`(AI layer: ${res.aiError})`}</Text> : null}
            </Stack>
          </SectionMessage>

          {res.warnings.map((w, i) => (
            <SectionMessage key={i} appearance="warning" title="Warning">
              <Text>{w}</Text>
            </SectionMessage>
          ))}

          <Heading size="small">Sources</Heading>
          {res.sources.map((s, i) => (
            <Stack key={i} space="space.050">
              <Text>
                <Strong>{s.title}: </Strong>
                {`“${s.sentence}”`}
              </Text>
              <Link href={s.url}>{`Open ${s.title}`}</Link>
            </Stack>
          ))}
        </Stack>
      )}
    </Stack>
  );
};

const App = () => {
  const [result, setResult] = useState(null);

  useEffect(() => {
    Promise.all([invoke("getFindings"), invoke("getPageList")])
      .then(([findings, list]) =>
        setResult({ ...findings, pages: (list && list.pages) || [] }),
      )
      .catch((err) => setResult({ error: String(err) }));
  }, []);

  if (!result) {
    return (
      <Stack space="space.100">
        <Heading size="large">ContextGuard AI</Heading>
        <Spinner />
        <Text>Analyzing your Confluence pages...</Text>
      </Stack>
    );
  }

  if (result.error) {
    return (
      <Stack space="space.100">
        <Heading size="large">ContextGuard AI</Heading>
        <SectionMessage appearance="error" title="Something went wrong">
          <Text>{result.error}</Text>
        </SectionMessage>
      </Stack>
    );
  }

  // ----- numbers for the overview -----
  const score = Math.max(
    0,
    100 - result.conflicts.length * 20 - result.outdated.length * 10,
  );
  const pages = result.pages || [];

  const conflictTitles = new Set();
  result.conflicts.forEach((c) => {
    conflictTitles.add(c.titleA);
    conflictTitles.add(c.titleB);
  });
  const outdatedTitles = new Set(result.outdated.map((o) => o.title));
  const healthyCount = pages.filter(
    (p) => !conflictTitles.has(p.title) && !outdatedTitles.has(p.title),
  ).length;

  const chartData = [
    ["conflict", "Pages with conflicts", conflictTitles.size],
    ["outdated", "Possibly outdated pages", outdatedTitles.size],
    ["healthy", "Healthy pages", healthyCount],
  ].filter((row) => row[2] > 0);

  const tableHead = {
    cells: [
      { key: "page", content: "Page" },
      { key: "edited", content: "Last edited" },
      { key: "status", content: "Status" },
    ],
  };

  const tableRows = pages.map((p, i) => {
    const isConflict = conflictTitles.has(p.title);
    const isOutdated = outdatedTitles.has(p.title);
    return {
      key: `row-${i}`,
      cells: [
        { key: "page", content: <Link href={p.url}>{p.title}</Link> },
        {
          key: "edited",
          content: p.lastEdited
            ? new Date(p.lastEdited).toLocaleDateString()
            : "unknown",
        },
        {
          key: "status",
          content: (
            <Inline space="space.100">
              {isConflict && (
                <Lozenge appearance="removed" isBold>
                  Conflict
                </Lozenge>
              )}
              {isOutdated && (
                <Lozenge appearance="moved" isBold>
                  Outdated
                </Lozenge>
              )}
              {!isConflict && !isOutdated && (
                <Lozenge appearance="success" isBold>
                  Healthy
                </Lozenge>
              )}
            </Inline>
          ),
        },
      ],
    };
  });

  return (
    <Stack space="space.200">
      <Heading size="large">ContextGuard AI</Heading>
      <Text>Turn scattered knowledge into trusted decisions.</Text>

      <Tabs id="contextguard-tabs">
        <TabList>
          <Tab>Overview</Tab>
          <Tab>Ask</Tab>
          <Tab>{`Conflicts (${result.conflicts.length})`}</Tab>
          <Tab>{`Outdated (${result.outdated.length})`}</Tab>
        </TabList>

        <TabPanel>
          <Stack space="space.200">
            <SectionMessage
              appearance={
                score >= 80 ? "success" : score >= 50 ? "warning" : "error"
              }
              title={`Knowledge health: ${score}/100`}
            >
              <Text>
                {`Space "${result.spaceName}": ${result.pageCount} pages analyzed (${result.chunkCount} chunks). ${result.conflicts.length} possible conflicts, ${result.outdated.length} possibly outdated pages.`}
              </Text>
            </SectionMessage>

            {chartData.length > 0 && (
              <DonutChart
                data={chartData}
                colorAccessor={0}
                labelAccessor={1}
                valueAccessor={2}
                title="Pages by status"
                subtitle="How trustworthy is this space?"
              />
            )}

            <Heading size="medium">All pages</Heading>
            <DynamicTable head={tableHead} rows={tableRows} />
          </Stack>
        </TabPanel>

        <TabPanel>
          <AskBox />
        </TabPanel>

        <TabPanel>
          <Stack space="space.200">
            {result.conflicts.length === 0 && (
              <SectionMessage appearance="success" title="No conflicts found">
                <Text>The pages in this space agree with each other.</Text>
              </SectionMessage>
            )}
            <AiScanV2
              knownPairs={result.conflicts.map((c) =>
                [c.titleA, c.titleB].sort().join("|"),
              )}
              outdatedTitles={Array.from(outdatedTitles)}
            />
            {result.conflicts.map((c, i) => (
              <SectionMessage
                key={i}
                appearance="error"
                title={`${c.titleA} vs ${c.titleB}`}
              >
                <Stack space="space.100">
                  <Text>
                    <Strong>Why flagged: </Strong>
                    {c.reasons.join("; ")}
                  </Text>
                  <Text>
                    <Strong>{c.titleA}: </Strong>
                    {`“${c.quoteA}”`}
                  </Text>
                  <Link href={c.urlA}>{`Open ${c.titleA}`}</Link>
                  <Text>
                    <Strong>{c.titleB}: </Strong>
                    {`“${c.quoteB}”`}
                  </Text>
                  <Link href={c.urlB}>{`Open ${c.titleB}`}</Link>
                  <FixButton
                    payload={{
                      kind: "conflict",
                      titleA: c.titleA,
                      quoteA: c.quoteA,
                      titleB: c.titleB,
                      quoteB: c.quoteB,
                      reasons: c.reasons,
                      outdatedA: outdatedTitles.has(c.titleA),
                      outdatedB: outdatedTitles.has(c.titleB),
                    }}
                  />
                  <TicketButton
                    summary={`Docs conflict: ${c.titleA} vs ${c.titleB}`}
                    description={`ContextGuard AI found conflicting information.\nWhy flagged: ${c.reasons.join("; ")}\n${c.titleA}: ${c.quoteA}\n${c.urlA}\n${c.titleB}: ${c.quoteB}\n${c.urlB}`}
                  />
                </Stack>
              </SectionMessage>
            ))}
          </Stack>
        </TabPanel>

        <TabPanel>
          <Stack space="space.200">
            {result.outdated.length === 0 && (
              <SectionMessage
                appearance="success"
                title="Nothing looks outdated"
              >
                <Text>No signs of old information were found.</Text>
              </SectionMessage>
            )}
            {result.outdated.map((o, i) => (
              <SectionMessage key={i} appearance="warning" title={o.title}>
                <Stack space="space.100">
                  <Text>
                    <Strong>Why flagged: </Strong>
                    {o.reasons.join("; ")}
                  </Text>
                  <Text>{`“${o.quote}”`}</Text>
                  <Link href={o.url}>{`Open ${o.title}`}</Link>
                  <FixButton
                    payload={{
                      kind: "outdated",
                      title: o.title,
                      quote: o.quote,
                      reasons: o.reasons,
                    }}
                  />
                  <TicketButton
                    summary={`Outdated page: ${o.title}`}
                    description={`ContextGuard AI flagged this page as possibly outdated.\nWhy flagged: ${o.reasons.join("; ")}\n${o.quote}\n${o.url}`}
                  />
                </Stack>
              </SectionMessage>
            ))}
          </Stack>
        </TabPanel>
      </Tabs>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
