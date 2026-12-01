---
title: 'Test scope — REQ-137'
requirement_id: 'REQ-137'
risk_class: 'HIGH'
---

# Test scope — REQ-137

Extracted from `compliance/plans/REQ-137/implementation-plan.md` §1.

| AC  | Summary                                                                                                                  | SRS-ID      | Verification |
| --- | ------------------------------------------------------------------------------------------------------------------------ | ----------- | ------------ |
| AC1 | Given a client that sets `x-real-ip` or a leading `x-forwarded-for` entry to many values, When it calls `/api/auth/*` mo | REQ-SEC-004 | unit + e2e   |
| AC2 | Given one address, When it makes 30 calls to `/api/auth/*` in a minute, Then all are allowed and the 31st gets 429 with  | REQ-SEC-004 | unit + e2e   |
