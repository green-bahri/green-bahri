Green Bahri Championship - UI/UX upgrade

Updated files:
- colleges.html: rebuilt championship page structure and Arabic RTL content.
- css/style.css: page visual system, responsive layouts, illustrations and motion.
- js/colleges.js: data-aware rendering, approved-only aggregation, empty states, counters and scroll reveal.

Important data integrity notes:
- The uploaded source ZIP contained only a demo HTML/CSS/JS set. Its JavaScript included fictional colleges, student names, points, trees and participants; those records have been removed.
- This version does NOT connect to Supabase or another backend.
- It can consume window.GB when the real project loads it before js/colleges.js. Supported arrays: colleges, contributions (preferred), trees, missions (or tasks), and students.
- Contributions/trees/students are included only when status is approved (trees may also use documented). Records are deduplicated by id.
- Colleges are displayed only when supplied by the administration data. No college names have been invented.
- The 16 competing-college headline is the fixed value stated in the brief. The submitted archive did not include the 19-college administration list.
- Mission point values are displayed only if present in window.GB.missions/window.GB.tasks. The 50-point headline appears only when a mission record actually has 50 points.
- Badge eligibility rules were not included in the submitted files, so the page does not invent numeric thresholds.

Integration note:
Place these files into the existing page's corresponding locations. Ensure the project's real data script runs before js/colleges.js and exposes window.GB with the arrays described above. Do not replace shared site shell files with this demo archive.


VISUAL UPDATE (November 2026)
- Added assets/championship-tree.webp: optimized transparent photorealistic tree image used in the hero.
- Added assets/bahri-gate.webp: optimized version of the user-provided University of Bahri gate photograph.
- Updated colleges.html with a campus identity feature after the hero and redesigned medal artwork for the two existing awards.
- Updated css/style.css for realistic tree presentation, calm hero background, campus photo layout, engraved metallic medal styling, responsive behavior, and reduced-motion support.
- No new libraries added. The existing JavaScript/data behavior was not changed.
- Note: the uploaded source remains a demo and does not include the live Supabase/admin dataset or confirmed badge award rules.

FINAL USER-REQUESTED CAMPUS IMAGE UPDATE
- Replaced assets/bahri-gate.webp with an optimized WebP conversion of the exact University of Bahri gate photo attached by the user in this turn.
- Kept the campus feature directly after the hero and before the remaining championship content.
- Preserved the original photo proportions on mobile to avoid cropping the gate.
- Refined hero lighting and added restrained tree parallax/wind motion, disabled for prefers-reduced-motion.

MISSION CARDS UPDATE (2026-11-30)
- Changed only the four existing mission-card visual areas and their responsive grid styling.
- Cards now remain in two columns on desktop and mobile.
- Replaced the former flat/abstract mission artwork with four separate WebP crops from the user's supplied reference image:
  planting, stream restoration, video creation, and photography.
- Preserved mission titles, descriptions, points labels, mission IDs, JS behavior, page sections, and all other page content.

AWARDS + COLLECTIVE IMPACT UPDATE (2026-11-30)
- Replaced the two CSS-built award visuals with the user's supplied medal artwork: "وسام صانع أثر" and "وسام الكلية المتميزة".
- Updated the second award heading and description to match the supplied college award.
- Removed the decorative star glyphs and illustrated tree from the collective-impact section.
- Used the user's supplied University of Bahri campus-approach photograph as a compressed WebP background with a dark green overlay so white Arabic text remains readable.
- No mission cards, scoring logic, data sources, or other page sections were changed.

POINTS DISCLOSURE + AWARDS UPDATE (2026-11-30)
- Added a compact “كشف النقاط” button beside the missions heading. It opens a responsive dialog with the student/college scoring table and approval explanation; it does not add a long page section.
- Added concise point summaries to the four mission cards.
- Corrected the award-card HTML structure and kept the two awards side by side on desktop and mobile.
- Clarified the individual “صانع أثر” award: highest-scoring student at season end, with a minimum of 300 points; it is not awarded if nobody reaches 300.
- Clarified the “الكلية المتميزة” award: college with the highest approved point total at season end, with no fixed winning ceiling.
- The point schedule shown is the latest discussed scheme: planting 10 student / 5 college per approved tree; water restoration 150 student points shared among registered contributors / 100 college points once per approved project; photo 20 / 10; video 100 / 50. Photo/video repeat limits must be configured and enforced by backend/admin rules before launch.

SUBMISSION UI INTEGRATION LIMITATION
- All four mission cards still open a mission-specific participation form. It collects student identity, college, phone, team members, mission-specific details, description, and evidence attachments.
- This archive is a static front-end demo and contains no Supabase URL/key, database schema integration, server endpoint, or admin inbox. The form therefore does not transmit submissions yet. It supports a `window.GB.submitContribution(FormData)` handler; connect that handler to the real backend with secure access rules before enabling live submissions. Never put a Supabase service-role key in browser code.
