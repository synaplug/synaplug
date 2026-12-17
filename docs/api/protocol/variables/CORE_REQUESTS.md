[@synaplug/protocol](../../README.md) / [@synaplug/protocol](../README.md) / CORE\_REQUESTS

# Variable: CORE\_REQUESTS

> `const` **CORE\_REQUESTS**: readonly \[`"initialize"`, `"$/ping"`, `"shutdown"`, `"ai.listModels"`, `"ai.testConnection"`, `"ai.probeModel"`, `"ai.chat"`, `"ai.chatWithEffort"`, `"ai.generateImage"`, `"ai.editImage"`, `"mockup.generate"`, `"mockup.edit"`, `"mockup.applyDesignSystem"`, `"mockup.newRemoteProject"`, `"mockup.recover"`, `"mockup.openTurn"`, `"mockup.importImage"`, `"mockup.testConnection"`, `"mockup.extension"`\]

Calls from the host to the connector (requests, with a response).

In the code, "core" names the host. A connector's [RpcPeer](../classes/RpcPeer.md) accepts
these requests (`accepts.requests`). Each one has its params and result
schemas in [REQUEST\_SCHEMAS](REQUEST_SCHEMAS.md). The 1.1 additions are `ai.generateImage`,
`ai.editImage`, `mockup.openTurn`, `mockup.importImage`,
`mockup.testConnection` and `mockup.extension`. The 1.2 addition is
`ai.chatWithEffort`.
