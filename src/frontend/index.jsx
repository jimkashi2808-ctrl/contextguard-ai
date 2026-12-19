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
    invoke("getPages").then(setResult);
  }, []);

  if (!result) {
    return (
      <>
        <Heading size="large">ContextGuard AI</Heading>
        <Spinner />
        <Text>Reading your Confluence pages...</Text>
      </>
    );
  }

  if (result.error) {
    return (
      <>
        <Heading size="large">ContextGuard AI</Heading>
        <SectionMessage appearance="error" title="Something went wrong">
          <Text>{result.error}</Text>
        </SectionMessage>
      </>
    );
  }

  return (
    <Stack space="space.200">
      <Heading size="large">ContextGuard AI</Heading>
      <Text>
        Read {result.pageCount} pages and created {result.chunks.length} chunks.
      </Text>

      {result.chunks.map((chunk, index) => (
        <Stack key={index} space="space.050">
          <Text>
            <Strong>
              {chunk.title} (part {chunk.chunkNumber})
            </Strong>
          </Text>
          <Text>
            Last edited:{" "}
            {chunk.lastEdited
              ? new Date(chunk.lastEdited).toLocaleDateString()
              : "unknown"}
          </Text>
          <Text>{chunk.text}</Text>
          <Link href={chunk.url}>Open page</Link>
        </Stack>
      ))}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
