import React, { useEffect, useState } from "react";
import ForgeReconciler, {
  Text,
  Heading,
  Strong,
  Link,
  Stack,
  Spinner,
  Button,
  Textfield,
  SectionMessage,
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
        setState({ status: "done", key: res.key, url: res.url });
      }
    } catch (e) {
      setState({ status: "error", message: String(e) });
    }
  };

  if (state.status === "done") {
    return <Link href={state.url}>{`Ticket created: ${state.key}`}</Link>;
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
    invoke("getFindings")
      .then(setResult)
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

  const score = Math.max(
    0,
    100 - result.conflicts.length * 20 - result.outdated.length * 10,
  );

  return (
    <Stack space="space.200">
      <Heading size="large">ContextGuard AI</Heading>
      <Text>Turn scattered knowledge into trusted decisions.</Text>

      <SectionMessage
        appearance={score >= 80 ? "success" : score >= 50 ? "warning" : "error"}
        title={`Knowledge health: ${score}/100`}
      >
        <Text>
          {`Space "${result.spaceName}": ${result.pageCount} pages analyzed (${result.chunkCount} chunks). ${result.conflicts.length} possible conflicts, ${result.outdated.length} possibly outdated pages.`}
        </Text>
      </SectionMessage>

      <AskBox />

      <Heading size="medium">Possible conflicts</Heading>
      {result.conflicts.length === 0 && (
        <SectionMessage appearance="success" title="No conflicts found">
          <Text>The pages in this space agree with each other.</Text>
        </SectionMessage>
      )}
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
            <TicketButton
              summary={`Docs conflict: ${c.titleA} vs ${c.titleB}`}
              description={`ContextGuard AI found conflicting information.\nWhy flagged: ${c.reasons.join("; ")}\n${c.titleA}: ${c.quoteA}\n${c.urlA}\n${c.titleB}: ${c.quoteB}\n${c.urlB}`}
            />
          </Stack>
        </SectionMessage>
      ))}

      <Heading size="medium">Possibly outdated pages</Heading>
      {result.outdated.length === 0 && (
        <SectionMessage appearance="success" title="Nothing looks outdated">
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
            <TicketButton
              summary={`Outdated page: ${o.title}`}
              description={`ContextGuard AI flagged this page as possibly outdated.\nWhy flagged: ${o.reasons.join("; ")}\n${o.quote}\n${o.url}`}
            />
          </Stack>
        </SectionMessage>
      ))}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
