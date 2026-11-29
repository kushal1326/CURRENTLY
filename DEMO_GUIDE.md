# CURRENTLY — Live Demo Guide

A practical runbook for a short hackathon presentation. The main path uses English voice commands in Chrome; a text fallback is included if browser speech recognition is unavailable.

## Before the demo

1. Start the app from the project root with `docker compose up --build`, then open [http://localhost:8080](http://localhost:8080). If Docker is unavailable, run `npm ci` and `npm run dev`, then open the Vite URL shown in the terminal.
2. For a clean sample household, open the app in a fresh Chrome Incognito window. Household settings persist in browser local storage, so an existing profile may show a changed budget or usage.
3. Allow microphone access if Chrome asks. In the app, set the assistant language to **English · India**. Check that the microphone control is visible and that the text command field works.
4. Keep the dashboard visible and have the AC cost planner in view. The sample household already includes a 1,500 W AC.

## 90-second demo script

### 0:00–0:15 — Set up the scenario

**Say:** “A household wants to keep its monthly electricity spending under control. The bill is still an estimate, but CURRENTLY helps make appliance use and budget trade-offs easier to see.”

Point out the monthly consumption, estimated bill, and budget cards. A fresh sample profile starts with 314.7 kWh estimated monthly use, a ₹3,000 budget, and an estimated bill of about ₹2,643.

### 0:15–0:30 — Ask about the bill

Click the microphone and say:

> **“How much is my estimated bill?”**

Show the recognized request and the assistant's spoken and on-screen reply. This demonstrates a voice question receiving a response based on the current household estimate.

### 0:30–0:45 — Set a tighter budget

Click the microphone and say:

> **“Set my budget to 2000 rupees.”**

The budget card updates. Then ask:

> **“How much budget is remaining?”**

The assistant should explain that the current estimate is about ₹643 over the ₹2,000 budget. This makes the budget gap visible instead of implying the household is under its limit.

### 0:45–1:05 — Log AC use and review its impact

Say:

> **“I used my AC for 3 hours.”**

CURRENTLY records 4.5 kWh of AC use (the sample AC is rated at 1,500 W), updates the household estimate to 319.2 kWh, and updates the estimated bill to about ₹2,681. Point to the updated dashboard and recent activity.

In the **AC cost planner**, set **Extra AC hours this month** to `3`. Explain that this is a separate what-if calculation: it estimates another 4.5 kWh and about ₹38 extra at the sample tariff. The planner does not log those hours or change the household data.

### 1:05–1:30 — Close with the insight

Say:

> **“CURRENTLY makes the estimate conversational and actionable: I can ask a question, change a budget, log an appliance's usage, and immediately see how the estimate responds. It combines that assistant flow with a dashboard, while keeping the assumptions visible.”**

If time permits, finish with **“Show my usage.”** The app opens the usage breakdown, where appliances are ranked by estimated monthly consumption.

## Exact Chrome voice command sequence

Use a fresh sample profile for the figures below. Click the microphone before each phrase and wait for the assistant to finish processing before starting the next command.

1. `How much is my estimated bill?` — about ₹2,643 at the sample tariff.
2. `Set my budget to 2000 rupees.` — changes the monthly budget to ₹2,000.
3. `How much budget is remaining?` — reports that the estimate is about ₹643 over budget.
4. `I used my AC for 3 hours.` — logs 4.5 kWh against the sample 1,500 W AC.
5. `How much electricity did I use this month?` — reports 319.2 kWh.
6. `How much is my estimated bill?` — reports about ₹2,681 after the logged usage.
7. `Show my usage.` — opens the appliance usage breakdown.

The AC cost planner is an on-screen what-if control, not a voice command: enter `3` in **Extra AC hours this month** to display an additional estimate of 4.5 kWh and about ₹38. This planned amount stays separate from logged usage.

## Realistic household scenario

A household starts with sample appliance ratings and daily runtimes. The dashboard estimates 314.7 kWh and about ₹2,643 for the month using a sample tariff of ₹8.40 per kWh. The user wants to keep spending near ₹2,000, so they set that budget and see that the current estimate is already above it. After logging three hours of AC usage, the estimate rises to 319.2 kWh and about ₹2,681. The AC planner then helps compare the cost of three *additional* AC hours without recording them as actual usage. This is a planning conversation based on the app's sample household, not a live meter reading.

## What makes CURRENTLY different

A typical electricity dashboard mainly presents charts and totals. CURRENTLY pairs those views with a voice-and-text command flow that can change household settings and log appliance usage, then show the updated estimate and a spoken or written response. The estimate assumptions remain visible, and the AC planner separates hypothetical usage from recorded usage.

## 30-second backup if the microphone fails

Keep the same demo flow and use the text field at the bottom of the assistant panel. Type and submit these commands one at a time:

1. `How much is my estimated bill?`
2. `Set my budget to 2000 rupees.`
3. `How much budget is remaining?`
4. `I used my AC for 3 hours.`

Point to the visible assistant replies and changed dashboard values. If there is time, set the AC planner's extra hours to `3`. You can say: “The command and household update still work; microphone recognition is provided by the browser and is not required for text interaction.”

## Limitations to explain

- **Consumption and cost are estimates.** Monthly kWh uses appliance wattage and daily runtime over a 30-day estimate, plus usage manually logged through the assistant. Cost uses a sample tariff of ₹8.40 per kWh; actual provider bills may differ.
- **No physical meter or provider connection.** CURRENTLY does not read a smart meter, utility account, or live electricity usage.
- **Speech recognition depends on the browser.** Chrome may require microphone permission and a supported secure context. Browser support and recognition availability can vary. The app also uses browser speech synthesis for spoken replies when available. Text entry remains available if speech recognition fails.
- **Sample data affects the figures.** Existing local browser data can change the budget and usage shown. Use a fresh Incognito window for the sample starting figures.

## Final pre-submission checklist

- [ ] The app starts and loads at the URL you plan to present (`http://localhost:8080` for Docker Compose, or the Vite URL for local development).
- [ ] The dashboard, assistant, AC planner, and usage page are visible and responsive at your presentation screen size.
- [ ] You have a fresh sample profile, or you know the current saved values and have adjusted your explanation accordingly.
- [ ] Chrome is set to English · India, microphone permission is allowed, and the voice button starts listening.
- [ ] You have tried the bill, budget, remaining-budget, and 3-hour AC commands in sequence.
- [ ] You have confirmed the estimated usage and bill update after logging AC hours.
- [ ] You know how to set the AC planner to `3` extra hours and explain that it is a what-if, not logged usage.
- [ ] The text-command fallback is ready in case voice recognition fails.
- [ ] You can clearly state that readings and costs are estimates, use a sample tariff, and do not come from a meter or provider.
- [ ] If presenting with Docker, the image has been built and the container is running before you begin.
