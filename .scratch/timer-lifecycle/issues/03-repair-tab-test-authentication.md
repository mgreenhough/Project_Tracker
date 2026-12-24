# 03: Repairing Tab test authentication

**What to build:** Make the Tab route tests authenticate consistently with the test environment, so backend test results reflect route behavior rather than unexpected 401 responses.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] The Tab route tests authenticate with valid test credentials without depending on production secrets or unavailable local configuration.
- [ ] All Tab route tests pass with their expected response statuses.
- [ ] The backend test command runs one canonical copy of the tests and passes after a build.
