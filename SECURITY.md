# Security policy

## Reporting a vulnerability

Report vulnerabilities privately, through GitHub: open the **Security** tab of the repository
and choose **Report a vulnerability**
([direct link](https://github.com/synaplug/synaplug/security/advisories/new)). Only the
maintainers can see the report.

Never report a vulnerability in a public issue, a pull request or a discussion.

Include what you can of the following:

- the affected package and version, or the affected section of the specification;
- a description of the problem and of its impact;
- the steps, or a minimal input, that reproduce it;
- a suggested fix, if you have one.

The maintainers acknowledge the report, assess it, and keep you informed of the progress. A fix
is prepared in a private advisory, released, and then the advisory is published. With your
agreement, you are credited in the advisory.

## Supported versions

| Package              | Version | Supported |
| -------------------- | ------- | --------- |
| `@synaplug/protocol` | 1.2.x   | Yes       |

Security fixes are released for the latest minor version of the current major version.

## Scope

This repository defines the protocol and its reference code. These problems are in scope:

- a schema of `@synaplug/protocol` that accepts a message, a manifest or a feed it should
  refuse: a size limit that does not hold, a closed list that lets another value through, a
  field that escapes validation;
- the manifest rules: a relative path (`entry.main`, `files[].path`) that escapes the package,
  a declared file permission that reaches the root, the whole home folder or a parent segment,
  an environment variable name that gets past the reserved and secret-like name rules;
- the update feed rules of `@synaplug/protocol/feed`: a `serial` rollback or an expired feed
  that is accepted, a third-party URL that gets past the admission rules (https to a public
  host name only), a change of signing key that is not detected;
- `RpcPeer`: a response matched to the wrong request, a cancellation or a closed channel that
  leaves a request running, an invalid message that is not reported as a protocol error;
- a difference between the JSON Schema files and the zod schemas that a host relying on the
  JSON Schema files could exploit;
- a flaw in the protocol design itself: a message or a rule that lets a connector read another
  connection's secrets, act beyond its declared permissions, or mislead the host.

These are out of scope here:

- a vulnerability in a particular host or connector implementation, which belongs to that
  project;
- signature verification and DNS resolution, which the host performs with its own crypto and
  network APIs (the package uses none);
- the limits the protocol documents itself. For example, network permissions are shown to the
  user but not filtered in protocol 1, and the network guard reported through `host.netlog` is
  a testing aid, not a defence against a malicious connector.

When in doubt, report privately: the maintainers will tell you whether the problem is in scope.
