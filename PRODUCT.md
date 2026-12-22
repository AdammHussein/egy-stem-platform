# Product

<!-- impeccable:product-schema 1 -->

> Written from the owner's build brief (Dec 2026). Items marked *(inferred)* were not confirmed directly.

## Platform

web

## Users

- **Students.** Two tracks: *Young Innovators* aged 8–12 (Scratch, App Inventor, Arduino, Micro:bit, AI) and *STEM school students* (Robotics & Programming Level 1 → Level 2). They watch recorded sessions, submit tasks, check grades and ask questions. Many use phones on mobile data *(inferred from "mobile-first, fast on low bandwidth")*.
- **Parents.** Give consent for under-18s. A parent view is planned for a later phase.
- **Instructors.** STEM.org-certified trainers. They manage sessions and tasks, grade work, follow up with students, and approve AI grading suggestions.
- **Admin.** The EGY STEM team. They activate subscriptions by hand, manage users, devices, licenses and announcements.

About 500 students a year.

## Product Purpose

Students subscribe to a course, watch protected video sessions in order, submit tasks, and see published grades. Instructors and an AI assistant follow up with them. Success means students finish courses: sessions watched, tasks submitted, nobody silently falling behind.

## Positioning

EGY STEM teaches through Learn → Practice → Experiment → Build, with STEM.org Accredited™ educational experience and STEM.org Certified™ instructors. The platform adds structured follow-up (at-risk flags, nudges) and a course-grounded bilingual assistant that is safe for children.

## Operating Context

- Arabic (Egyptian, RTL) and English. Arabic is the default *(inferred)*.
- Payment is manual at first. Students request a course and an admin activates it, usually after a WhatsApp contact (wa.me/201554883300). Egyptian payment gateways come later.
- Video is encrypted HLS from Cloudflare R2. The Windows Desktop Player is the strongest protection option.
- Total video infrastructure budget: under $200 a year.

## Capabilities and Constraints

- Roles: student, instructor, admin. Roles are set server-side only.
- Course access comes only from server-written `enrollments/{uid}_{courseId}`.
- Grades are invisible to students until published. AI score suggestions are never published without instructor approval.
- Two devices per student.
- Screen recording cannot be fully blocked. The product deters it and makes leaks traceable, and says so honestly.
- AI assistant name: one configurable constant (`shared/assistant.config.json`). Currently "Zaki / ذكي". Final name is TBD.

## Brand Commitments

- Name "EGY STEM". The logo combines a circuit ring with the Egyptian flag and a perforated metallic-blue wordmark (`ik.imagekit.io/bqpjqxdxd/Website/Eg stem 02 small.png`).
- egystem.com uses navy `#1D3557`, a light-blue primary, and STEM.org badges in teal and orange.
- The existing app has a light/dark theme toggle that must be kept.
- Tagline: "Learn. Build. Innovate."

## Evidence on Hand

- Course catalog: `Downloads/EGY STEM Brief.pdf` (6 kids subjects, 2 STEM-school levels, session counts).
- STEM.org Accredited™ / Certified™ badges (provided by the owner).
- Contact: instagram.com/egystem, facebook.com/EGY.STEM.EDU, WhatsApp +20 155 488 3300.
- No testimonials, prices or enrollment numbers are confirmed. Do not invent them. (The old homepage's "5000+ Members" is unverified.)

## Product Principles

1. Server decides access. The client only displays it.
2. Honest about limits: never over-promise protection or AI ability.
3. Child-first: minimal data, safe responses, parental consent.
4. Nobody falls behind unnoticed.
5. Fast on a cheap phone and a slow connection.

## Accessibility & Inclusion

- Full RTL support. Arabic and English at equal quality.
- WCAG 2.1 AA contrast and keyboard access. Respect reduced-motion settings.
- Young readers (8–12): short sentences, clear actions.
