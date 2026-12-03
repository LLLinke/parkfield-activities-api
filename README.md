# Parkfield Activities — Express.js API

Back end for the CST3144 coursework (student M01136703). Node.js + Express.js with the **native MongoDB driver**; data lives in **MongoDB Atlas**.

## Submitted links

| Item | URL |
| --- | --- |
| [Vue.js App] GitHub repository | https://github.com/LLLinke/parkfield-activities-web |
| [Vue.js App] GitHub Pages (live app) | https://lllinke.github.io/parkfield-activities-web/ |
| [Express.js App] GitHub repository | https://github.com/LLLinke/parkfield-activities-api |
| [Express.js App] Render route returning all lessons | https://m01136703-parkfield-activities.onrender.com/lessons |

## Environment

| Variable | Purpose |
| --- | --- |
| `PARKFIELD_MONGO_URI` | Atlas connection string |
| `PARKFIELD_DB` | Database name, default `parkfield_m01136703` |
| `PARKFIELD_WEB_ORIGIN` | Origin of the GitHub Pages site, e.g. `https://lllinke.github.io` |
| `PORT` | Provided by Render |
| `PARKFIELD_BIND` | Listens on `0.0.0.0` by default |
| `PARKFIELD_EDIT_KEY` | Optional; when set, direct activity edits need the `X-Parkfield-Edit-Key` header |

## Run locally

```powershell
npm ci
npm run seed
npm start
```

## Routes

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/lessons` | All activities as JSON. `term` searches topic, location, price and spaces; `teacher` and `group` filter. |
| GET | `/teachers` | Teachers with their IDs. |
| GET | `/photos/:file` | Activity photograph; a missing file returns a JSON 404. |
| POST | `/orders` | Saves `{ name, phone, lines: [{ lesson, count }] }`. `token` is optional and generated when omitted. |
| PUT | `/lessons/:id` | Sets any activity attribute. With `{ reservation, space }` it confirms a reservation inside one transaction. |
| GET | `/enrolment/:lessonid` | Number of places already reserved for an activity. |

## Collections

`lesson` (topic, location, price, space, category, photo, teacher), `teacher` (firstName, lastName), `order` (name, phone, lines, status).
