AI Banner Generator — ALL PHASES

Phase 1:
- Creative Direction
- Best Match / Other Good Options
- Confidence / Why this match
- Regenerate Direction
- Local persistence

Phase 2:
- Save Concept
- Recent History (12 local items)
- Open/Delete history
- Export JSON
- Prompt modes: Full / Direction / Editable

Phase 3:
- Why not the others?
- Share Concept
- Import Concept JSON

Resource-conscious architecture:
- No framework, no npm, no database, no server.
- Existing banner-data.json remains the source of the 12 banner prompts.
- recommendation-data.json is a tiny static rule file.
- State uses browser localStorage.
- No external API calls in this build.
- Run through VS Code Live Server / localhost, not file://.


UI update:
- AI Creative Direction panel reduced in height and spacing for a more balanced homepage layout.
- No recommendation logic or banner data was removed.
