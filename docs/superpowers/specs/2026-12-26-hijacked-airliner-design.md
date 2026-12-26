# Hijacked Airliner (version 18)

**Goal:** a new map and mission: storm a hijacked airliner on an airport apron without hitting the passengers.

**What you play**
- Start behind the police line. Ten hijackers: two at the stairs, two walking around the plane, one behind each open door, four in the aisle.
- You get three flashbangs. The mission is won when all ten are down.
- 32 passengers sit in the rows with their hands on their heads. One bullet of yours that hits a passenger loses the mission. A hijacker's stray bullet does not.
- Seats hide people but do not stop bullets, so a shot through a seat back can hit who sits in it.
- Also in Custom Battle and at night (the cabin and terminal are lit, the apron is dark).

**How it is made**
- `game/airport.js`: map data, painted apron, passengers. `missions.js` `airport()`: the mission. `world.soft(p)`: places where bullets pass with 90% of their speed.
- Cabin, stairs, terminal and hangars are our own models. The outside of the plane, vehicles, tower and people are credited in `game/credits.html`.
- From over 34 m away the inside of the cabin is not drawn; the plane itself always is.

**Approaches looked at:** real opening doors and evacuating passengers (much more animation work for little play), or static passengers with bullet tests (picked).
