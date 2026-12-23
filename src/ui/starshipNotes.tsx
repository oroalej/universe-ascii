import type { MissionId } from '@/core/missions/index.ts';
import type { MissionNotes } from '@/ui/missionNotes.tsx';

const STAGES =
  'The bases grow over years in less than two minutes. The Sun stands here as on the day of the landing the whole time, so its light and the shadows do not follow those years.';

/** For the missions with Starship, which are planned: what is published, and what is only an example. */
export const starshipNotes: Readonly<
  Record<Extract<MissionId, `starship-${string}`>, MissionNotes>
> = {
  'starship-moon': {
    craft: [
      {
        name: 'Super Heavy',
        text: 'The booster. It comes back to the launch tower, which catches it with two arms, so that it can fly again.',
        facts: [
          ['Height', '72 m'],
          ['Diameter', '9 m'],
          ['Engines', '33 Raptors, which burn methane'],
          ['Push at the start', '80.8 million N'],
          ['Fuel and oxygen', '3,650 t'],
        ],
      },
      {
        name: 'Starship, the lander',
        text: 'A Starship without fins and heat tiles, because it never comes back to the Earth. The crew lives at its top, and a lift brings it down to the ground.',
        facts: [
          ['Height', 'about 52 m'],
          ['Cabin with two airlocks', 'more than 600 cubic metres'],
          ['Lift', 'starts about 35 m above the ground'],
          ['Cargo, without a crew', 'up to 100 t, says SpaceX'],
        ],
      },
      {
        name: 'Depot and tankers',
        text: 'Tankers are to bring fuel up, load after load, and the depot is to keep it for Starship. How many flights that takes is disputed: Elon Musk says six or eight, NASA’s inspector general said more than ten, and an adviser of NASA said up to 22.',
        facts: [['First try to fill one ship from another', 'planned for 2027']],
      },
      {
        name: 'Orion',
        text: 'NASA’s ship for the crew. Four astronauts flew around the Moon in it on Artemis II. It cannot land on the Moon: two of the four wait in it above.',
        facts: [
          ['Capsule', '5 m wide, 3.3 m high'],
          ['Wings', '19 m from tip to tip'],
        ],
      },
    ],
    real: (
      <>
        <p>
          <strong>Nobody has made this flight yet.</strong> Starship reached an orbit for the first
          time in September 2026. In December 2026 the booster and the ship of the same flight were
          both caught for the first time. It has not been to the Moon, and has not filled another
          ship yet. NASA will choose later whether Starship or Blue Moon from Blue Origin lands the
          first crew of Artemis. NASA is also looking at an extra rocket stage for Orion, which
          could change this plan.{' '}
        </p>
        <p>
          <strong>Published:</strong> the height and width of the booster, the lander and Orion, the
          steps of the flight in NASA’s plan of October 2026, and the times of the launch, which
          SpaceX planned for Starship’s flight in December 2026. The heights of the orbits, 281 km,
          up to 34,534 km, and 120 km above the Moon, come from a paper of SpaceX that was online by
          2024. It allows wide limits, and the plan has changed since.
        </p>
        <p>
          <strong>Worked out for this example:</strong> the dates, and the paths between them with
          the real pull of the Earth, the Moon and the Sun. The climb and most of the booster’s way
          back roughly follow the speeds and heights that SpaceX showed during flight 15. That
          booster was not caught, so the catch here is worked out. How high Orion and Starship meet
          has not been published. Here that orbit was chosen to fit the launch, and the moment for
          its light. How long the ships stay docked, and the few hours between the two fillings, are
          made up.
        </p>
        <p>
          <strong>An example too:</strong> the landing place. NASA has not named one for the base.
          The ridge here gets a lot of sunlight, and Blue Origin’s first lander is to go there. The
          hills are a model, not measured heights: the large craters lie where maps have them, and
          the small ones and the rocks are made up. The ground is drawn smoother where the base
          grows.
        </p>
        <p>
          <strong>Made up:</strong> where things stand in the base, and how most of them look. The
          solar panels and the small landing engines of the lander follow pictures of 2023 that
          SpaceX has not confirmed. Rovers, drills, the reactor and houses are in the plans of NASA,
          and landing pads are one of its ideas. The city, the factories and the long track are
          goals of SpaceX without a fixed date. NASA expects its base to be spread out over many
          square kilometres, much wider than here. {STAGES}
        </p>
      </>
    ),
    sources: [
      'Plan of the flight: NASA, “NASA, Partners Accelerate Lander Development for 2028 Moon Missions”, 23 October 2026; Space.com, on how many launches of Starship that needs, 2026; NASA, “NASA, Northrop Grumman Work Toward Extra Kick for Artemis”, 12 December 2026',
      'Starship: SpaceX, “Starship” and “The Moon”, new.spacex.com, read in December 2026; NASA Office of Inspector General, IG-26-004, 2026; Creech et al., “NASA’s Human Landing System: Demonstrating the Capability to Land Artemis Astronauts on the Moon by 2028”, IAC 2026. Smaller engines for the landing: The Space Bucket, “A Closer Look At Life Inside SpaceX’s Lunar Starship”, 2023; its look: NASA, “NASA, SpaceX Illustrate Key Moments of Artemis Lunar Lander Mission”, 2024, and AmericaSpace, 1 December 2023',
      'Orbits: SpaceX, “Attachment A, Technical Information to Supplement Schedule S”, for the FCC, without a date, copy of December 2024 at danielmarin.naukas.com',
      'Planned times of the launch: starbaseevents.com, Starship flight 16. Heights and speeds: egnaro9/flight-replay on GitHub (MIT licence), from the webcast of flight 15',
      'State of Starship: Spaceflight Now, “Double catch: historic milestone for SpaceX’s revolutionary Starship launcher”, 22 December 2026',
      'Base of NASA: NASA, “Moon Base phases”, nasa.gov/moonbase-phases; NASA, HSMD-400 Volume 2, “Moon Base”, December 2026. A crew every six months: NASA, “NASA Unveils Initiatives to Achieve America’s National Space Policy”, 24 March 2026. How far away ships land: NASA Goddard, “NASA’s Artemis Base Camp on the Moon Will Need Light, Water, Elevation”, 2021. Dust against radiation: Simonsen and Nealy 1991, NASA TP-3079',
      'Goals of SpaceX: Space.com, “A city on the Moon: why SpaceX shifted its focus away from Mars”, 2026; SpaceX, prospectus (S-1), 2026',
      'Landing place: Gläser et al. 2014, Icarus 243, 78; NASA, “9 Phenomena NASA Astronauts Will Encounter at Moon’s South Pole”, 2024',
    ],
  },
  'starship-mars': {
    craft: [
      {
        name: 'Starship',
        text: 'The ship for Mars is to keep its heat shield, because it falls through the air there. That it looks like the ship of today, with fins and black tiles, is assumed. It is to land on its tail, and has to be filled again on Mars to come back.',
        facts: [
          ['Height', '52 m'],
          ['Diameter', '9 m'],
          ['Engines', 'six Raptors, three of them for empty space'],
          ['Fuel and oxygen', '1,600 t'],
        ],
      },
      {
        name: 'Fuel from Mars',
        text: 'Water from ice and carbon dioxide from the air are to become methane and oxygen. Electric power splits the water, and the Sabatier process makes the methane. Nobody has done that on Mars yet.',
        facts: [
          ['For one ship', 'about 1,200 t, in a study of 2022'],
          ['Power for that', '1 to 10 MW, a rough guess of Elon Musk in 2019'],
        ],
      },
    ],
    real: (
      <>
        <p>
          <strong>Nobody has made this flight yet.</strong> No Starship has left the orbit around
          the Earth yet, or filled another one. In 2026 SpaceX put the Moon before Mars. A study of
          2024 found no way to make a flight to Mars and back work with the numbers that SpaceX has
          published.
        </p>
        <p>
          <strong>Published:</strong> the size of the ship, the steps of the flight, a trip of about
          six months, 7.5 km/s at the top of the air of Mars, and about 40 seconds for the landing
          burn, which Elon Musk named in 2017. Those numbers may still change.
        </p>
        <p>
          <strong>Worked out for this example:</strong> the dates, with the real places of the
          planets, the path between them, and the way through the air. For that the ship weighs 250
          t and gets 0.4 times as much lift as drag, which are assumptions. The air at the ground is
          taken as 0.02 kg in a cubic metre. NASA gives about 0.016, and it changes with the
          seasons. The ship lies on its back at first, so that the air holds it down. In 2017 SpaceX
          showed a simulation in which its ship did that too. For the ship of today it has not said
          how it wants to steer there.
        </p>
        <p>
          <strong>An example too:</strong> the place, which is one of the four main candidates in a
          study with SpaceX of 2021. Elon Musk called this region the leading candidate in 2025. The
          wide pattern of cracks is known there, and it points to ice not far below. Each stone is
          made up.
        </p>
        <p>
          <strong>Made up:</strong> where things stand, how the robots, the plant for the fuel, the
          houses and the domes look, and how many ships come. SpaceX has shown pictures of such a
          base, and in 2025 Elon Musk called one of them a rough concept. {STAGES}
        </p>
      </>
    ),
    sources: [
      'Plans: SpaceX, “Mars & Beyond” and “Starship”, new.spacex.com; Musk 2017, “Making Life Multiplanetary”, transcript, spacex.com; The Space Review, “Starship setbacks and strategies”, 2025. Robots first, and the pictures: Elon Musk, talk of 29 May 2025, transcript at aicoin.com. Entry on its back: C. Handmer, “SpaceX update at IAC 2017”',
      'When: Teslarati, “Elon Musk predicts when SpaceX will land on the Moon and Mars”, December 2026; Space.com, “A city on the Moon: why SpaceX shifted its focus away from Mars”, 2026; Fox Business, 9 February 2026',
      'Doubts: Maiwald et al. 2024, Scientific Reports 14, “About feasibility of SpaceX’s human exploration Mars mission scenario with Starship”',
      'Landing place: Golombek et al. 2021, LPSC 52, 2420; HiRISE image ESP_060811_2205; USGS 2025, publication 70266466; Space.com, on Elon Musk’s Starship update, May 2025',
      'Fuel, people and distances: Heldmann et al. 2022, New Space, “Mission Architecture Using the SpaceX Starship Vehicle to Enable a Sustained Human Presence on Mars”. Power: Elon Musk, quoted by Inverse, 15 October 2019',
      'Air of Mars: NASA, “Mars Fact Sheet”',
    ],
  },
};
