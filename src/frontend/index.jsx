import React, { useEffect, useState } from "react";
import ForgeReconciler, {
  Text,
  Heading,
  Strong,
  Link,
  Stack,
  Spinner,
  SectionMessage,
} from "@forge/react";
import { invoke } from "@forge/bridge";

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

  return (
    <Stack space="space.200">
      <Heading size="large">ContextGuard AI</Heading>
      <Text>
        {`Analyzed ${result.pageCount} pages (${result.chunkCount} chunks) in the space "${result.spaceName}". Found ${result.conflicts.length} possible conflicts and ${result.outdated.length} possibly outdated pages.`}
      </Text>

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
