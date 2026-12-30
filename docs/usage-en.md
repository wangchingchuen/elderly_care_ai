# Using CareTrace

Run the following in PowerShell from the project folder:

```powershell
.\scripts\start.ps1
```

Open **http://127.0.0.1:5000** and select **English** at the top right. Select **繁體中文** to switch back. The browser remembers your preference. Dialogs also include a language switch; unsaved fields, selected files, playback position and the current answer stay in place.

On the homepage, select **Upload a video** or drop a clip onto the main photo. The default **Quick analysis** saves it under a separate local Demo profile and includes daily activities. Select **Upload and analyze** to open the results in the workspace. To remove the trial, delete the video and then the profile under **Videos & data**.

To manage an existing caseload instead, select **Workspace** on the homepage or open `/workspace`.

1. Select **Create resident**. Enter an alias, bed or room, and optional background.
2. Select **Add video**, choose a local MP4, MOV, WebM or AVI, and enter its actual recording start time. The limit is 512 MB and 15 minutes. Leave daily behavior analysis enabled to use OmDet alongside pose analysis.
3. Wait for analysis. On **Overview**, play the skeleton preview and select **Assign tracks** if prompted. Check only the IDs belonging to this resident. Verify them against the replay.
4. Use **Video analysis** to replay skeleton evidence or the local original. Select colored timeline segments to seek directly to an event.
5. In **Care records**, ask questions such as “Are there any possible falls?” or “Compare eating records this week and last week.” Select **All dates** to set a date range for questions and event details. Dates in a question take precedence for that answer.
6. Open **Manual review**, select a review result and save your notes. Excluded events are omitted from answers; the review history remains available.
7. Under **Event details**, use the magnifying glass to search by behavior, video or note. The review status filter applies to this list. **Export CSV** includes all events for the selected resident and dates. Column headings, behavior names and review statuses use the selected language. Names and notes remain exactly as entered, with spreadsheet formula protection applied to CSV cells.
8. Use **Videos & data** to view or delete videos. Deleting a video also removes its evidence and related query records. Delete a resident's videos before deleting the resident.

Both languages use the same records, models and actions. Switching an existing answer translates its evidence-based text without submitting another model query. Dates in records are displayed in Taiwan time (UTC+8). JSON exports retain stable machine identifiers.

Models run locally and use existing pretrained weights; no training or API key is required. The first run may download models. A clearly labeled keyword fallback is used if the local language model is unavailable or its classification does not match explicit keywords.

Candidates need human review. Missing evidence does not establish that an event did not happen; model scores are not clinical probabilities. Eating candidates do not establish actual intake. Resident background is a reference for the caregiver, not an automated care decision.

For a new installation, run `scripts/setup.ps1` first. See [operations](operations.md) for configuration and [RTX 5090 notes](training-5090.md) for the existing training assessment.
