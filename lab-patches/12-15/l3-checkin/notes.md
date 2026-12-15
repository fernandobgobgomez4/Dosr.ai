# L3 · Weekly check-in lab (2026-12-15)
Artifact: https://claude.ai/artifact/8K3WzU89Su2ESN332R82JF
Base: integration 9f51cc7 (code/BASE.txt). Patch: code/lab.patch (new components/progress/CheckInLab.tsx + ProgressDeck switch).
Lab flags: window.__labVariant = { checkin: 'A'|'B', open?: true (sheet open on load), done?: true (saved view) }.
A = Then and now (box = photo pair, replaces PhotoStrip; sheet leads with photos). B = Kuma recap (Kuma + wins tiles, photo second).
Both: waist behind "+ Add a measurement"; zero wins hidden; save -> in-sheet "Week N kept" (Kuma proud + week squares), button "Keep week N".
Sample photos = assets/images/male-body.svg inverted (photos.mjs), served at https://lab.local/* by cap.mjs route (SignedImage treats data: URLs as cloud paths).
Building it for real: Pro rules unchanged; blade.tsx still uses old CheckInSheet; week number = checkins.length + 1 (counts kept weeks, not consecutive).
Calls: C1 A or B (pick A) · C2 A replaces Then-and-now strip · C3 count kept weeks, not a streak · C4 hide zero wins.
