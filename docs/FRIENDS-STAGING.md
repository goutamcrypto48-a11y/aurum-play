# Friends and private games

The authenticated practice app uses the isolated staging project. Offline V3 continues to keep all progress on the device. A verified session and practice-v1 acceptance are required online. Do not reuse a staff identity as a player.

Friends supports player IDs, requests, invitations, room recovery, reporting and blocking. Tic-tac-toe uses server turns and revision checks with 24-hour rooms. Activity shows finished boards, rematches and friend standings. Best result per opponent counts each UTC day and week.

Challenges supports two sealed picks for Win Go, Trx Win Go, K3, 5D, MotoRace and Sum Sprint. Create a 30-minute room with an invite code, target an accepted friend, or enter the matching queue. Only one answer per side. The server reveals both choices after settlement. Both correct or both wrong is a draw. Spectators need a separate code enabled by both players. Revocation rotates the code. Foreground clients poll for changes. No balances, prizes or stakes. These rooms are separate from controlled demos.

The database and Chromium tests use disposable accounts. Live email and multi-device acceptance remain open. See TEST-RESULTS.md.
