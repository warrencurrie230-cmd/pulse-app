# Pulse: your fitness and health training app

A personal training app for your phone. It reads your HRV, sleep, resting heart rate and activities from
intervals.icu, gives you a daily readiness score, follows a weekly plan and tracks your lifts.

## Run it on your phone (first time)

1. **Install Node.js** on your computer: download the "LTS" version from https://nodejs.org and install it.
2. **Install Expo Go** on your phone from the App Store or Google Play.
3. **Unzip** this folder somewhere easy, like your Desktop.
4. **Open a terminal in the folder.**
   - Mac: open Terminal, type `cd ` (with a space), drag the folder into the window, press Enter.
   - Windows: open the folder, click the address bar, type `cmd`, press Enter.
5. Install the app's libraries (only needed once, takes a few minutes):
   ```
   npm install
   ```
6. Start the app:
   ```
   npx expo start
   ```
7. A QR code appears. **iPhone:** scan it with the Camera app. **Android:** scan it from inside Expo Go.
   Your phone and computer must be on the same Wi-Fi. If it won't connect, stop with Ctrl+C and run
   `npx expo start --tunnel` instead.

When you change a file and save it, the app on your phone updates by itself.

## Connect intervals.icu

1. In intervals.icu: **Settings → Developer Settings**. Note your athlete ID (like `i123456`) and generate an API key.
2. In the app: tap the **gear** on the Today screen, enter both, tap **Connect**.

The key is stored only on your phone, in its secure storage. Never put it in the code or share it.
To get Garmin data, link Garmin to intervals.icu (intervals.icu → Settings → Connections).

intervals.icu doesn't send Garmin's body battery, so the app calculates an **Energy estimate** instead:
your sleep score, adjusted for HRV and resting heart rate against your normal, minus yesterday's training load.
The Health tab shows how each day's number was worked out.

## Where things are

| File | What it does |
| --- | --- |
| `src/app/(tabs)/index.js` | Today screen |
| `src/app/(tabs)/train.js` | Plans and the weekly schedule |
| `src/app/(tabs)/log.js` | Workout history |
| `src/app/(tabs)/progress.js` | Charts, records, fitness and fatigue |
| `src/app/(tabs)/health.js` | HRV, body battery, sleep, resting HR trends |
| `src/app/settings.js` | intervals.icu connection |
| `src/app/workout/[id].js` | The screen you use during a workout |
| `src/lib/library.js` | **Your exercises and plans: a good first file to edit** |
| `src/lib/coach.js` | Readiness score, energy estimate and weight suggestions |
| `src/lib/intervals.js` | Talks to intervals.icu |
| `src/lib/store.js` | Saves your data on the phone |
| `src/components/` | Shared pieces: buttons, cards, charts, icons |

Files in `src/app/` are screens: each file is one screen, and the folder layout sets the navigation.

## Pulse Coach (AI training and nutrition plans)

The coach is a separate page in Claude that uses your own Claude plan, so it costs nothing extra:
https://claude.ai/artifact/CB1mW6smyYmtHLN7gG3iUt

1. In Pulse Coach, fill in **Profile** and **Instructions**, then chat on the **Coach** tab. It asks questions, then you tap **Build my plan**.
2. On the **Plan** tab, tap **Copy plan for Pulse**.
3. In Pulse, open the **Coach** tab and tap **Paste and import**. Today and Train now follow the plan, and Today shows a nutrition card. Water and calorie goals come from the plan.
4. **Check in as you train.** Once a week (Today reminds you), or whenever something changes, tap **Copy my data and open coach**. In Pulse Coach, open **Check-in**, tap **Paste**, add how it's going, and tap **Review and update my plan**. The coach compares what was planned with what you did and with your recovery. It then rewrites the rest of the plan (weights, volume, easier days, nutrition) and explains what changed. Copy the updated plan and **Paste and import** it in Pulse.
5. Between check-ins, Pulse adapts each day on its own: on a low-readiness day it drops a set and shows your coach's rules for days like that.

Files: `src/lib/coachplan.js` reads the plan and builds the data summary; `src/app/(tabs)/coach.js` is the Coach tab.

## Food, meals and the weekly report

- **Meal planner** (Pulse Coach → Meals): the coach plans meals that hit your plan's targets, never using your allergens, plus a shopping list. Copy the plan into Pulse to bring the meals across.
- **Food tab**: log what you eat against your targets, tap "Ate this" on a planned meal, re-add saved foods with one tap, and open the shopping list. What you log also goes to the coach at check-ins.
- **Weekly report** (top of Progress): sessions done vs planned, time, load, kg lifted, new bests, recovery compared with the week before, and nutrition averages. Use the arrows to see earlier weeks. The Log tab lists every activity and shows whether intervals.icu is connected and syncing.

Files: `src/app/(tabs)/food.js`, `src/app/shopping.js`, `src/app/(tabs)/log.js`, `src/lib/nutrition.js`, `src/lib/report.js`, `src/components/WeeklyReport.js`.

## Weather and session reviews

- **Weather** (`src/lib/weather.js`, `src/app/weather.js`): forecasts from [Open-Meteo](https://open-meteo.com) (free, no key). For today's outdoor ride or run, Pulse says whether to go out or use the trainer, the best start time, and, from your saved routes, which way to head first so the wind is behind you on the way home. Your location and routes are stored only on your phone.
- **Session reviews** (`src/lib/review.js`, `src/app/review/[id].js`): open after you finish a session, or from the Log. Compares the session with the plan, your recent sessions and that morning's recovery; you add how it felt, which goes to your coach with your data. "Ask your coach" copies it for a full review in Pulse Coach.
- **Garmin**: Coach → Send next 7 days to Garmin puts sessions on your intervals.icu calendar as guided workouts.
- **Performance** (`src/lib/performance.js`, `src/app/performance.js`, from the top of Progress): race readiness for your next race, fitness/fatigue/form with a forecast to race day, predicted race times (from your watch's VO2 max and your recent sessions), time in heart-rate and power zones, and your thresholds. Each session's zones show in its review.
- **Plan vs actual** (`src/lib/compliance.js`): each finished session is matched to the planned one by date and sport (closest length if there are two). The review and the Train tab show planned vs done duration, distance, load, time easy/moderate/hard (from the planned steps vs your zone times), exercise-by-exercise for gym sessions, and a % match. The week strip marks each day ✓ on plan, ~ partly, ✗ missed.
