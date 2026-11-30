# Use-case test report

Run 30 Nov 2026, 18:25 IST against http://localhost:4190/tickit/ (demo mode). **35/35 passed.**

| # | Use case | What the test does | Result |
|---|---|---|---|
| UC01 | Students log complaints themselves (photo optional) | Riya files a room complaint with no photo → it lands as 'Waiting for HR' and her HR (Arjun) is alerted. | ✅ Pass |
| UC02 | Photo can be attached at filing | Riya files with a photo → photo is stored on the complaint and shown on its page. | ✅ Pass |
| UC03 | Mess is out of scope | The category list has no mess / food option. | ✅ Pass |
| UC04 | Both personal and common-area complaints | Common complaint needs a spot; hostel-mate Kabir sees it (reporter hidden); Aditi in Hostel 12 doesn't. | ✅ Pass |
| UC05 | Me too on common issues | Kabir taps Me too on Riya's common complaint → he is recorded as a supporter. | ✅ Pass |
| UC06 | 'Already reported' only for common-area complaints | My room + matching words → no list. Common area + cooler → existing cooler issue offered with Me too. | ✅ Pass |
| UC07 | Stop the same person filing the same thing twice | Kabir re-files 'Ants near window' while it's still open → blocked with a clear message. | ✅ Pass |
| UC08 | HR (not the student) sets priority; that auto-forwards to SA | Riya has no priority button. Arjun sets Urgent → status 'With SA office', shows in SA's To-assign, Riya is told. | ✅ Pass |
| UC09 | HR can't reject — only send back for info | No reject option anywhere. Arjun sends back → Riya sees 'HR needs more info', adds detail, resubmits. | ✅ Pass |
| UC10 | HR can mark duplicates | Riya files a second cooler complaint; Arjun merges it into #1002 → it shows 'Merged', Riya now backs #1002. | ✅ Pass |
| UC11 | Some hostels have several HRs | Infra Sec adds Kabir as a second HR for Hostel 9 → Kabir gets the HR queue and can set priority too. | ✅ Pass |
| UC12 | SOS skips HR and goes straight to SA | Riya files SOS → 'With SA office', priority SOS, 2-hour deadline; SA, HR and Infra Sec alerted. | ✅ Pass |
| UC13 | Priority levels with deadlines (SOS 2h, Urgent 12h, Medium 48h, Low 7d) | Arjun sets Low on one complaint and Urgent on another → deadlines are 168h and 12h. | ✅ Pass |
| UC14 | Several SA clerks can assign | Pooja assigns the SOS (#1006) to Ramesh; Verma assigns another complaint → both work. | ✅ Pass |
| UC15 | Visit scheduled around class timings; student told the slot | Assigning Riya's job on a Monday 10:45 warns of her Section H class; at 17:30 no warning; Riya gets a 'Visit scheduled' alert. | ✅ Pass |
| UC16 | Contract workers get a PDF job card | Verma assigns #1006 to a contract electrician with no login → job card PDF downloads. | ✅ Pass |
| UC17 | Permanent worker: sees job, can hold, must add a photo to finish | Ramesh opens #1013, puts it on hold with a reason, resumes, 'Mark work done' stays disabled until a photo is added. | ✅ Pass |
| UC18 | Student verifies the fix (or reopens it) and rates | Riya says 'Not fixed' on #1005 → back to SA with a fresh deadline; after redo, 'Yes, fixed' + 4 stars → Resolved. | ✅ Pass |
| UC19 | Common-area fixes can be confirmed by the HR | Worker finishes common job #1013; Arjun (HR, not the reporter) confirms it. | ✅ Pass |
| UC20 | Missed deadlines escalate to HR and SA office | Deadline on an assigned job passes → the 15-minute job alerts HR, both SA clerks and Infra Sec, once; card shows Overdue. | ✅ Pass |
| UC21 | Unconfirmed fixes close themselves after 72 hours | #1005 marked done 80h ago with no reply → the job closes it as Resolved. | ✅ Pass |
| UC22 | Complaints are not anonymous to the people handling them | SA and the assigned worker see the student's name and phone on #1003. | ✅ Pass |
| UC23 | Infra Sec is not the HR | Infra Sec has no HR queue, no priority/assign buttons on any complaint, still sees everything and gets SOS + overdue alerts. | ✅ Pass |
| UC24 | There is no warden | No warden in the login list, the role list or anywhere in the demo people. | ✅ Pass |
| UC25 | Water quality (TDS) shown only to that hostel; HR posts for own hostel only | Aditi (H12) sees only H12 coolers and can't switch to H9; Riya can't post; Arjun can post only to Hostel 9. | ✅ Pass |
| UC26 | Board is folded so it isn't cluttered; TDS hidden until opened | On load no TDS numbers are visible, sections are one-line rows, opening one closes the other; live outage stays open. | ✅ Pass |
| UC27 | Deleted board posts can be recovered (Pooja's question) | Pooja removes a notice → it goes to 'Recently removed' with her name → she restores it. | ✅ Pass |
| UC28 | Entrance TV screen works without login, shows no personal details | Infra Sec makes Hostel 9's link → opens logged-out with water/outages/QR, no room numbers; a wrong link is refused. | ✅ Pass |
| UC29 | Hostel-mates find out about common issues without hunting | Arjun confirms Riya's common issue → Kabir gets an in-app (not email) 'same problem?' alert; WhatsApp share button is there. | ✅ Pass |
| UC30 | Every worker has cases to show | Ramesh, Suresh, Salim and Anil each have at least one open job and a 'New job' alert. | ✅ Pass |
| UC31 | Hindi mode has no English UI text left | Switch to हिंदी and visit Home, New, a complaint, Board (all sections), Alerts, SA desk and Worker jobs: no English label, dates in Hindi. | ✅ Pass |
| UC32 | Server errors appear in Hindi too | In Hindi mode, re-filing an open complaint shows the error in Hindi. | ✅ Pass |
| UC33 | Mobile first: nothing spills sideways on a phone | At 390px wide, every main screen for student, SA and worker fits the width and has the bottom nav. | ✅ Pass |
| UC34 | Desktop uses the full width; complaint opens beside the queue | At 1440px the SA desk shows all 5 columns on screen; clicking a card opens the side drawer with the queue still behind it. | ✅ Pass |
| UC35 | Assigning from the drawer updates the queue at once | Verma assigns the SOS from the drawer → it leaves 'To assign' and appears in 'Scheduled' without a reload. | ✅ Pass |
