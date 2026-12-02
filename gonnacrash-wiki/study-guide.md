---
type: Study Guide
title: GonnaCrash system design study wiki
description: Study notes on system design inspired by the GonnaCrash home page.
sources:
  - id: gonnacrash-home
    resource: https://gonnacrash.com/
    title: GonnaCrash home page
---

# System design study wiki: GonnaCrash

## 1. Source and scope

[GonnaCrash](https://gonnacrash.com/) describes itself as a free system design game: draw a system, send traffic through it, find what breaks, and fix it. Its page also links to design questions including [URL shortener](https://gonnacrash.com/questions/url-shortener), [rate limiter](https://gonnacrash.com/questions/rate-limiter), and [notifications](https://gonnacrash.com/questions/notifications). These are the site's claims and examples, not a guarantee that its model represents a production system.

The notes below are **study interpretation**, not a description of the game's internal rules. The public home page was read without running its scripts. The linked URL shortener and rate limiter pages returned HTTP 403; notifications and how-to-play requests timed out. The interactive content and linked lessons were not inspected, so this is not a complete guide to the site.

## 2. Start with a request path

A system design shows how parts cooperate to provide a service. Start with one user action, such as opening a short link. Draw a client, a service, and a data store. Use arrows to show the request and the response. State what each part does and what data it needs.

Separate **requirements** from design choices. For example, “a user can resolve a short link” is a function; “store mappings in a database” is one possible design. Record assumptions about expected traffic, acceptable delay, and what should happen during failure. Different assumptions can lead to different designs.

## 3. Traffic, capacity, and bottlenecks

Traffic is the work arriving at a system. Capacity is the work a part can handle under stated conditions. A bottleneck is a part that limits the path's throughput. If work arrives faster than it can be handled for a sustained period, waiting work can grow, responses can slow, and requests can fail or be rejected.

**Paper example:** Assume every request visits a service and a database once. The service can handle 100 requests per second and the database 60. Under these simplified assumptions the path is limited to 60 requests per second. At 80 requests per second, the database is the first capacity concern. These are invented exercise values, not GonnaCrash measurements. Burstiness, uneven request cost, and shared resources can change the result.

## 4. Change one constraint at a time

- **Replication:** Add service instances to share work. This helps only if requests can be distributed and another part, such as the database, does not remain the limit.
- **Caching:** Keep a copy of frequently read data closer to the request path. This can reduce database reads, but the copy can become stale. Decide when to refresh or invalidate it.
- **Queues:** Put work aside for later processing. A queue can absorb a temporary burst, but it does not create unlimited processing capacity. Track backlog age and size.
- **Rate limiting:** Restrict how much work enters within a period. This can protect a service, but rejected or delayed requests affect users. Choose a fair policy and a clear response.

Each option trades one concern for another. After a proposed change, follow the path again and identify the next likely constraint. A design that survives one traffic pattern can fail under another.

## 5. Failure, measurement, and trade-offs

List failure cases separately from high traffic: a service instance stops, a data store is unavailable, or a network call times out. Decide what the user sees and whether the system can recover. Retrying may help a transient failure, but too many retries can add load. For operations with side effects, consider how to prevent duplicate effects.

Choose measurements that answer a question: request rate shows incoming work; error rate shows failed work; latency shows how long responses take; queue depth shows waiting work. An average alone can hide slow requests. Interpret each measurement in its time window and alongside the others.

## 6. Apply the method to three examples

These are suggested study questions, not claims about the linked lessons:

1. **URL shortener:** Where is the mapping stored? What happens when a popular link receives many reads? How fresh must a cached mapping be?
2. **Rate limiter:** What is counted, over what period, and for which user or client? What happens when the counter store is unavailable?
3. **Notifications:** Which work can happen later? What happens if delivery is slow or an attempt is repeated? How will pending work be observed?

For each example, draw the request path, write one normal and one peak-load assumption, predict a bottleneck, and propose one change with its cost. Do this on paper; no traffic generation or interaction with the site is needed.

## 7. Glossary

| Term | Meaning |
| --- | --- |
| Request | A message asking a system to perform work. |
| Throughput | Completed work per unit of time. |
| Latency | Time taken to complete a request or operation. |
| Bottleneck | A constraint that limits the flow of work. |
| Cache | A stored copy used to serve some requests without fetching the original each time. |
| Queue | A place where work waits for processing. |
| Retry | Another attempt after an operation fails or times out. |

## 8. Review questions

1. Why can adding service instances fail to increase end-to-end throughput?
2. In the paper example, what assumption makes the database the limiting part?
3. What can go wrong if a cache contains an old mapping?
4. Why can a queue handle a short burst but not solve a permanently overloaded worker?
5. Which measurements would help distinguish slow processing from failed requests?
6. What new risk can a retry create for a notification or payment?
