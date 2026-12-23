import type { GoalId } from '@/core/trip/goals.ts';

/** The vehicles to choose from: Starship, and the fastest that people have built, each in its own field. */

export const MACHINE_KINDS = [
  { id: 'space', label: 'Spacecraft' },
  { id: 'crew', label: 'With people in space' },
  { id: 'air', label: 'In the air' },
  { id: 'ground', label: 'On the ground' },
] as const;
export type MachineKind = (typeof MACHINE_KINDS)[number]['id'];

export const MACHINE_IDS = [
  ...(['starship', 'parker', 'voyager', 'new-horizons', 'apollo', 'station'] as const),
  ...(['x43', 'x15'] as const),
  ...(['blackbird', 'concorde', 'thrust', 'maglev', 'car'] as const),
] as const;
export type MachineId = (typeof MACHINE_IDS)[number];

export interface Machine {
  id: MachineId;
  name: string;
  /** For marks on the screen. */
  short: string;
  /** Both as they stand in a sentence, for those that need an article. */
  inText?: { name: string; short: string };
  kind: MachineKind;
  /** km/s */
  speed: number;
  /** The speed as it was published. */
  official: string;
  /** What that is measured from. */
  measured: string;
  /** It was faster once, and this is what it does today. */
  ofToday?: true;
  title: string;
  when: string;
  /** Who flew or drove it. */
  who?: string;
  /** Whether it was built to fly to other worlds, so that it can coast there like a real spacecraft. */
  coasts?: true;
  /** Its longest side, m. */
  size: number;
  /** What it is known for, and how far it really got. */
  record: string;
  reach: string;
  /** Whether it could really go on such a trip, and where the answer is another one. */
  truly: string;
  elsewhere?: Partial<Record<GoalId, string>>;
  /** What else there is to tell. */
  facts: readonly (readonly [title: string, text: string])[];
  sources: readonly string[];
  /** Other words that find it. */
  also: string;
}

const GUINNESS = 'Guinness World Records';
const KMH = 1 / 3600;
const NOT_YET =
  'Not yet. Before it can leave for the Moon or for Mars, other Starships have to fill it up in orbit, says SpaceX. No Starship has ever been filled up there. SpaceX names 2028 as the earliest year for cargo flights to the Moon and to Mars.';

export const machines: readonly Machine[] = [
  {
    id: 'starship',
    name: 'SpaceX Starship',
    short: 'Starship',
    kind: 'crew',
    speed: 27_900 * KMH,
    official: 'about 27,900 km/h',
    measured: 'the Earth’s centre',
    coasts: true,
    title: 'The rocket that is meant for Mars',
    when: '2026',
    size: 52,
    record:
      'SpaceX builds it to fly people to the Moon and to Mars. This is the upper stage of a rocket with two: 52 m long, 9 m wide and made of stainless steel. It got into orbit for the first time on 28 September 2026.',
    reach:
      'So far it has only flown close to the Earth, about 260 km up. Three of its 16 flights got into orbit. On the last one, on 21 December 2026, the launch tower caught the booster, and about 22 hours later the ship as well.',
    truly:
      'Not as it is. It is built for the Moon and for Mars, and even for that, other Starships first have to fill it up in orbit, says SpaceX. No Starship has ever been filled up there.',
    elsewhere: { moon: NOT_YET, mars: NOT_YET },
    facts: [
      [
        'How fast it really is',
        'In its orbit 260 km up, everything goes around the Earth at about 27,900 km/h. In a live video of November 2026 it was 26,442 km/h, which fits its speed over the turning ground.',
      ],
      [
        'Six months to Mars',
        'That is what SpaceX says. NASA says that a flight to Mars generally takes seven to ten months.',
      ],
      [
        'Caught by a tower',
        'On 14 November 2026 a ship came back from 14 rounds in orbit. It lit three engines, swung upright and sank into the arms of the launch tower. No ship had been caught before.',
      ],
      [
        'Larger than the Moon rocket',
        'With its booster it stands 124 m tall. The Saturn V of the Apollo flights had 111 m. The 33 engines of the booster push more than twice as hard.',
      ],
      [
        'A ship of steel',
        'The first plan was carbon fibre. In December 2018 Elon Musk said that it would be stainless steel, which stays strong in the heat. Thousands of tiles protect it on its way back through the air.',
      ],
      [
        'What it burns',
        'It takes 1,600 t of liquid methane and liquid oxygen on board. It has six engines, and three of them have large nozzles for space.',
      ],
    ],
    sources: [
      'SpaceX, pages on Starship, the Moon and Mars, read in December 2026: sizes, fuel, engines, filling up in orbit, earliest year for the Moon and for Mars, six months',
      'Space.com, live page of 14 November 2026: 26,442 km/h at 260 km. The speed of 27,900 km/h is worked out from that height',
      'SpacePolicyOnline, 28 September, 14 November, 21 and 22 December 2026: first orbit, first catch, flight 16, nothing filled up in orbit yet',
      'Payload, 14 November 2026: the turn before the catch',
      'NASA, “What was the Saturn V?” and “How long does it take to get to the Moon, Mars, Jupiter?”',
      'Space.com, January 2019, and SpaceNews, December 2018: from carbon fibre to steel',
    ],
    also: 'spacex elon musk mars rocket super heavy booster',
  },
  {
    id: 'parker',
    name: 'Parker Solar Probe',
    short: 'Parker',
    kind: 'space',
    speed: 687_000 * KMH,
    official: '687,000 km/h',
    measured: 'the Sun',
    title: 'The fastest machine ever built',
    when: '24 December 2024',
    size: 6.55,
    record:
      'The fastest machine that people ever built falls past the Sun. On 24 December 2024 it first reached 687,000 km/h, only 6.2 million km above the surface. It has no big engine for that: the pull of the Sun does it.',
    reach:
      'Fast does not mean far. It goes around the Sun in 88 days: in close, and out again to about as far as Venus, 109 million km. Out there it is much slower. It cannot get away from the Sun.',
    truly:
      'Not like this. It only gets this fast deep down at the Sun, which pulls it in. Even there, it would need 197 km/s to get away for good, and it has 190.8.',
    facts: [
      [
        'A shield against the Sun',
        'Its heat shield was built for about 1,400 °C. At the closest pass its front got to about 980 °C, by the estimate of its team. In the shadow behind it, the craft itself stays at about 30 °C. Around 3.7 litres of water flow through its solar panels to cool them.',
      ],
      [
        'It touched the Sun',
        'On 28 April 2021 it was the first craft to fly into the atmosphere of the Sun, the corona.',
      ],
      [
        'Seven times past Venus',
        'Each time, Venus took some of its speed around the Sun, so that it fell closer in. At the start of December 2026 it flew its 30th close pass, in the middle of eleven days without contact, as planned.',
      ],
      [
        'Named after a living person',
        'It was the first NASA craft that was. In 1958 Eugene Parker foretold the wind of particles that blows from the Sun.',
      ],
    ],
    sources: [
      'NASA, Parker Solar Probe blog, 16 March and 9 December 2026: 430,000 mph or 687,000 km/h, passes, days without contact',
      `${GUINNESS}, closest approach to the Sun by a spacecraft: 6,167,590 km. It converts the same 430,000 mph to 692,000 km/h`,
      'NASA press kit of August 2018: heat shield, orbits of 88 days',
      'NASA, “Why won’t Parker Solar Probe melt?”, “NASA enters the solar atmosphere for the first time” and “NASA renames Solar Probe mission”',
      'JHU APL, news release of 27 December 2024: seven flybys of Venus, heat of the shield at the closest pass',
      'NASA, “Artifacts from NASA’s Webb, Parker Solar Probe on View at Smithsonian”: length',
      'JPL Horizons: position and speed, 190.8 km/s on 24 December 2024',
    ],
    also: 'sun corona fastest spacecraft human-made object record',
  },
  {
    id: 'voyager',
    name: 'Voyager 1',
    short: 'Voyager 1',
    kind: 'space',
    speed: 16.92,
    official: '60,900 km/h',
    measured: 'the Sun',
    ofToday: true,
    title: 'The farthest machine, and the fastest on its way out',
    when: 'December 2026',
    size: 17.4,
    record:
      'Nothing that people built is farther away, and none of the five craft that leave the solar system is faster. It left in 1977. Jupiter and Saturn threw it out at a speed that hardly falls any more: 16.9 km every second.',
    reach:
      'It left the bubble of the solar wind on 25 August 2012. On 18 November 2026 it was one light-day from the Earth: a call takes a day to get there, and the answer another day to come back.',
    truly:
      'Not any more. It is on its way out of the solar system and cannot turn around. It did not fly straight either: Jupiter and Saturn bent its way and threw it on.',
    facts: [
      [
        'A record of the Earth',
        'A gold-plated copper disc on its side holds sounds, pictures and greetings in 55 languages, for anyone who may ever find it.',
      ],
      [
        'Faster in the past',
        'For a few hours on 5 March 1979, deep in the pull of Jupiter, it did 37.1 km/s, measured from the Sun. As it left, Jupiter pulled it back to about 23.5, still 10 more than before. The Sun has slowed it since. The trip uses its speed of today.',
      ],
      [
        'Where it goes',
        'In about 40,000 years it will pass the star Gliese 445 at a distance of less than 2 light-years.',
      ],
      [
        'Repaired from a light-day away',
        'In November 2026 its data stopped. The team restored the settings of one of its computers, and on 19 December the first new measurements arrived.',
      ],
    ],
    sources: [
      'JPL Horizons: distance and speed on 23 December 2026, and speed at Jupiter in 1979',
      'NASA/JPL, “Voyager 1 makes history, reaching one light-day from Earth”, November 2026',
      'NASA, Voyager 1 mission page, and NSSDCA 1977-084A: record, encounters, shape',
      'Smithsonian National Air and Space Museum, Voyager spacecraft mock-up, full scale: length',
      'NASA, Voyager blog, December 2026: loss and return of data',
      'Bailer-Jones & Farnocchia 2019, RNAAS 3, 59: the stars that it will pass',
    ],
    also: 'farthest spacecraft interstellar golden record light-day',
  },
  {
    id: 'new-horizons',
    name: 'New Horizons',
    short: 'New Horizons',
    kind: 'space',
    speed: 58_338 * KMH,
    official: '58,338 km/h',
    measured: 'the Earth',
    title: 'The fastest launch',
    when: '19 January 2006',
    size: 3.2,
    record:
      'Nothing has ever left the Earth faster. Three quarters of an hour after its launch, this craft moved away at 58,338 km/h. It crossed the orbit of the Moon after nine hours. Apollo crews needed three days for that.',
    reach:
      'Jupiter after 13 months, Pluto after nine and a half years. It is still on its way out, with 13.6 km/s today, because the Sun has pulled it back all the time. It will never catch up with Voyager 1.',
    truly:
      'Not any more. It is far out past Pluto and cannot turn around. Three quarters of an hour after its launch it was this fast, measured from the Earth. Today it does 13.6 km/s, measured from the Sun, which has slowed it down.',
    elsewhere: {
      edge: 'It is on its way. In December 2026 it is about 66 times as far from the Sun as the Earth is, a little more than half of the way. But today it only does 13.6 km/s, measured from the Sun, which has slowed it down.',
    },
    facts: [
      [
        'Past Pluto',
        'On 14 July 2015 it flew by, about 12,500 km above the surface, and showed mountains of ice and a bright region in the shape of a heart.',
      ],
      [
        'On board',
        'It carries a little of the ashes of Clyde Tombaugh, who discovered Pluto in 1930.',
      ],
      [
        'Help from Jupiter',
        'The flyby of 28 February 2007 made it about 14,000 km/h faster and saved it years.',
      ],
      [
        'Asleep on the way',
        'In 2026 it woke up from its longest sleep, after 321 days. Its signal needed almost nine hours to reach us.',
      ],
    ],
    sources: [
      `${GUINNESS}, fastest Earth departure speed: 58,338 km/h`,
      'NASA history, “15 years ago: New Horizons launched to Pluto and beyond”: past the Moon’s orbit in nine hours',
      'NASA news releases of 28 February 2007 and 14 July 2015: Jupiter and Pluto',
      'NASA, “New Horizons wakes from hibernation in good health”, July 2026',
      'JPL Horizons: positions from an hour after the launch until today, 66.4 times as far from the Sun as the Earth is on 23 December 2026',
      'JHU APL, Hersman et al.: size and shape',
    ],
    also: 'pluto fastest launch arrokoth',
  },
  {
    id: 'apollo',
    name: 'Apollo 10',
    short: 'Apollo 10',
    kind: 'crew',
    speed: 39_937.7 * KMH,
    official: '39,937.7 km/h',
    measured: 'the Earth’s centre',
    title: 'The fastest people',
    when: '26 May 1969',
    who: 'Thomas Stafford, John Young, Eugene Cernan',
    size: 3.91,
    record:
      'Stafford, Young and Cernan are the fastest people ever. On their way back from the Moon they fell into the air at 39,937.7 km/h. Artemis II came close in April 2026, but by the figures that NASA gave it stayed a little slower.',
    reach:
      'To the Moon and back, as a rehearsal two months before the first landing. Their lander went down to 14.4 km above the Moon. People have been even farther out: Artemis II got 406,771 km from the Earth.',
    truly:
      'No. It was only this fast for a moment, because it fell to the Earth from as far away as the Moon. Then the air stopped it within minutes.',
    facts: [
      [
        'Falling back',
        'The Earth had pulled them in all the way from the Moon. The air stopped them in minutes, with up to 6.8 times their usual weight.',
      ],
      [
        'Close to the target',
        'The capsule came down in the Pacific, about 2.4 km from the place that was planned.',
      ],
      ['Where it is now', 'In the Science Museum in London, on loan since 1978.'],
      [
        'Artemis II',
        'On 10 April 2026 its crew came back at 39,692 km/h, according to NASA. A higher number was also printed, 29,839 mph. It is what comes out if “Mach 38.89”, which the screens on board showed, is multiplied by the speed of sound on the ground.',
      ],
    ],
    sources: [
      `${GUINNESS}, fastest speed achieved by humans: 39,937.7 km/h`,
      'NASA, Apollo 10 Mission Report (1969): 36,397 ft/s, 6.78 g',
      'NASA SP-4029, Apollo by the Numbers: times, splashdown, lowest point above the Moon',
      'NASA, Artemis II blog, 6 April 2026, and Reuters, April 2026: distance and speed of Artemis II',
      'Smithsonian National Air and Space Museum, command module of Apollo 10: size',
    ],
    also: 'moon fastest humans crew capsule re-entry artemis',
  },
  {
    id: 'station',
    name: 'International Space Station',
    short: 'Space Station',
    inText: { name: 'the International Space Station', short: 'the Space Station' },
    kind: 'crew',
    speed: 27_600 * KMH,
    official: '27,600 km/h',
    measured: 'the Earth’s centre',
    title: 'A home at 27,600 km/h',
    when: 'every day',
    size: 109,
    record:
      'People live at this speed. The station does 7.67 km every second, about 420 km above the ground, and it has to: any slower, and it would start to come down. With its panels it is 109 m long.',
    reach:
      'Once around the Earth in 93 minutes, about 15 and a half times a day. For all its speed it stays close to home: the ground is never much more than 420 km away.',
    truly:
      'No. This speed keeps it on its circle around the Earth. To get away from there, it would have to be about 1.4 times as fast.',
    facts: [
      ['Sixteen mornings a day', 'The crew sees the Sun rise and set about 16 times in 24 hours.'],
      [
        'It sinks all the time',
        'A little air is left up there and slows it down. Visiting ships push it up again. In September 2026 a freighter burned its engine for 18 minutes to do so.',
      ],
      [
        'Large and heavy',
        'It weighs about 420 tonnes, and has more room inside than a house with six bedrooms.',
      ],
    ],
    sources: [
      'NASA, Space Station facts and figures: 109 m, mass, room',
      'Wikipedia, International Space Station: 7.67 km/s, 92.9 minutes a lap',
      'NASA, Space Station blog, 25 September 2026: height, push of the freighter',
    ],
    also: 'iss orbit astronauts home',
  },
  {
    id: 'x43',
    name: 'X-43A',
    short: 'X-43A',
    inText: { name: 'the X-43A', short: 'the X-43A' },
    kind: 'air',
    speed: 3,
    official: 'Mach 9.68, about 10,800 km/h',
    measured: 'the air around it',
    title: 'The fastest aircraft that breathes air',
    when: '16 November 2004',
    who: 'nobody on board',
    size: 3.76,
    record:
      'No aircraft with an engine that breathes air has been faster: 9.68 times the speed of sound, about 33 km up. It was no longer than a small car, had no pilot, and was built to fly only once.',
    reach:
      'The engine ran for about ten seconds. Then it glided on over the Pacific for minutes. Its signal was lost close to the water, 1,574 km from where a bomber had dropped it.',
    truly:
      'No. Its engine needs air, and there is none in space. To leave the Earth, it would have to be almost four times as fast.',
    facts: [
      [
        'Swallowing air',
        'It burns hydrogen in air that rushes through at more than the speed of sound. Such an engine cannot start from standing: a rocket had to bring it up to speed first.',
      ],
      ['A nose of tungsten', 'That is the metal that melts last of all.'],
    ],
    sources: [
      `${GUINNESS}, fastest aircraft with an air-breathing engine: Mach 9.68, around 10,800 km/h`,
      'NASA NTRS 20050175679: height, Mach number, signal lost 850 nautical miles from the launch',
      'NASA fact sheet FS-040-DFRC, and NTRS 20110014424: engine, size',
    ],
    also: 'x43 x43a scramjet hypersonic nasa mach drone',
  },
  {
    id: 'x15',
    name: 'X-15',
    short: 'X-15',
    inText: { name: 'the X-15', short: 'the X-15' },
    kind: 'air',
    speed: 7_274 * KMH,
    official: '7,274 km/h',
    measured: 'the ground',
    title: 'The fastest rocket plane',
    when: '3 October 1967',
    who: 'William “Pete” Knight',
    size: 16,
    record:
      'A rocket with wings and a pilot. Pete Knight was let go from under a bomber over Nevada, lit the engine and reached 7,274 km/h, about 31 km up. Apart from craft that fly into orbit, no plane with a pilot has been so fast under its own power.',
    reach:
      'The whole flight took 8 minutes and 17 seconds, from Mud Lake in Nevada to a dry lake in California. Another X-15 once went up to 108 km, higher than the line where space is often said to begin.',
    truly:
      'No. It carried its own oxygen, so its engine could run without air. But its tanks were empty within a few minutes, and it had less than a fifth of the speed that it takes to leave the Earth.',
    facts: [
      [
        'It came back burned',
        'The heat cut through the holder of a dummy engine below the tail, which fell off as he turned to land.',
      ],
      [
        'White over pink',
        'A coat that was meant to burn away protected it. It was pink like an eraser. A white layer on top sealed it.',
      ],
      [
        'Pilots and astronauts',
        'Three aircraft made 199 flights. Eight of the twelve pilots earned the wings of an astronaut.',
      ],
    ],
    sources: [
      `${GUINNESS}, fastest rocket-powered aircraft: 7,274 km/h, 31,120 m`,
      'US Air Force flight report AD0856451 (1969): speed by radar, damage by heat',
      'Wikipedia, X-15 Flight 188 and North American X-15: places, times, highest flight',
      'NASA, X-15A-2 with external tanks: the pink coat',
      'Smithsonian National Air and Space Museum, North American X-15: flights and pilots',
    ],
    also: 'x15 rocket plane knight hypersonic mach 6.7',
  },
  {
    id: 'blackbird',
    name: 'SR-71 Blackbird',
    short: 'Blackbird',
    inText: { name: 'the SR-71 Blackbird', short: 'the Blackbird' },
    kind: 'air',
    speed: 3_529.56 * KMH,
    official: '3,529.56 km/h',
    measured: 'the ground',
    title: 'The fastest jet that takes off by itself',
    when: '28 July 1976',
    who: 'Eldon Joersz, George Morgan',
    size: 32.74,
    record:
      'A spy plane, black all over. Joersz and Morgan flew it over California at 3,529.56 km/h, the average of two runs. That is the highest official speed of any jet that takes off from a runway.',
    reach:
      'On 1 September 1974 another crew flew from New York to London in 1 hour and 55 minutes, and refuelled once in the air. That is still the record for crossing the Atlantic.',
    truly:
      'No. Its engines need air, and there is none in space. To leave the Earth, it would have to be more than eleven times as fast.',
    facts: [
      [
        'Hot and leaky',
        'In flight its skin got as hot as about 430 °C and stretched. On the ground the tanks leaked, because the plates only closed up when they were warm.',
      ],
      ['Black on purpose', 'Black paint gives off more heat, which kept it cooler.'],
      ['Never hit', 'North Vietnam fired about 800 missiles at it. None hit.'],
    ],
    sources: [
      'FAI, record 8865: 3,529.56 km/h on 28 July 1976',
      `${GUINNESS}, fastest flight across the Atlantic: 1 h 54 min 56.4 s`,
      'NASA fact sheet FS-030, SR-71: heat',
      'Wikipedia, Lockheed SR-71 Blackbird: leaks, paint, missiles',
      'enginehistory.org, SR-71 propulsion: size',
    ],
    also: 'sr71 lockheed spy plane jet mach 3',
  },
  {
    id: 'concorde',
    name: 'Concorde',
    short: 'Concorde',
    kind: 'air',
    speed: 2_179 * KMH,
    official: '2,179 km/h',
    measured: 'the air around it',
    title: 'Passengers at twice the speed of sound',
    when: '1976 to 2003',
    size: 62.1,
    record:
      'The airliner that flew twice as fast as sound, up to 18.3 km high. More than 2.5 million people flew with it at more than the speed of sound. Only the Soviet Tu-144 is said to have been a little faster.',
    reach:
      'On 7 February 1996 it flew from New York to London in 2 hours, 52 minutes and 59 seconds. No airliner has ever crossed the Atlantic faster.',
    truly:
      'No. Its engines need air, and there is none in space. To leave the Earth, it would have to be more than eighteen times as fast.',
    facts: [
      [
        'Longer in flight',
        'The heat of its speed made it 15 to 25 cm longer in the air than on the ground.',
      ],
      [
        'A nose that nods',
        'For take-off and landing the pointed nose was lowered, so that the pilots could see the runway.',
      ],
    ],
    sources: [
      'British Airways, Celebrating Concorde: size, passengers, stretch',
      'Wikipedia, Concorde: 2,179 km/h, height, nose',
      `${GUINNESS}, fastest flight across the Atlantic in a commercial aircraft; fastest airliner`,
    ],
    also: 'supersonic airliner british airways air france mach 2',
  },
  {
    id: 'thrust',
    name: 'ThrustSSC',
    short: 'ThrustSSC',
    kind: 'ground',
    speed: 1_227.985 * KMH,
    official: '1,227.985 km/h',
    measured: 'the ground',
    title: 'The fastest car',
    when: '15 October 1997',
    who: 'Andy Green',
    size: 16.5,
    record:
      'A car with two jet engines of a fighter. In the Black Rock Desert of Nevada, Andy Green drove it faster than sound: 1,227.985 km/h over a mile, out and back within an hour. Nobody has beaten that on land since 1997.',
    reach:
      'Its course was about 21 km long. At full speed that is one minute. The bangs of both runs shook buildings 24 km away.',
    truly:
      'No. Its jet engines need air, and its wheels need the ground. To leave the Earth, it would have to be more than thirty times as fast.',
    facts: [
      [
        'Just late',
        'Two days before, it had already gone faster than sound. But the second run began 49 seconds too late, so it was no record.',
      ],
      ['A thirsty car', 'It burned around 18 litres of fuel a second.'],
      [
        'Hard to drive',
        'Between 800 and 970 km/h, Andy Green said, it was “a massive handful, bordering on uncontrollable”.',
      ],
      [
        'Fifty years and a day',
        'That long before, on 14 October 1947, Chuck Yeager was the first to fly faster than sound.',
      ],
    ],
    sources: [
      'FIA, list of world records, category C: 1,227.985 km/h over the flying mile',
      'ThrustSSC reports of 13 and 15 October 1997, motorsport.com: runs, thunder',
      'Coventry Transport Museum, Thrust SSC: size, fuel',
      `${GUINNESS}, “1997: Land Speed Record”: words of Andy Green`,
    ],
    also: 'land speed record supersonic car jet andy green',
  },
  {
    id: 'maglev',
    name: 'L0 maglev train',
    short: 'Maglev train',
    inText: { name: 'the L0 maglev train', short: 'the maglev train' },
    kind: 'ground',
    speed: 603 * KMH,
    official: '603 km/h',
    measured: 'the ground',
    title: 'The fastest train',
    when: '21 April 2015',
    who: '49 people of the railway on board',
    size: 177.5,
    record:
      'It floats about 10 cm above its track, held and pushed by magnets. On 21 April 2015 seven cars with 49 people on board reached 603 km/h in Japan. It stayed above 600 km/h for 10.8 seconds.',
    reach:
      'The test line is 42.8 km long. In the same month a train went back and forth on it for 4,064 km in a single day.',
    truly:
      'No. It needs its track, which holds it and pushes it on. To leave the Earth, it would have to be more than sixty times as fast.',
    facts: [
      [
        'A long nose',
        'The front is 15 m long. It keeps the train quiet when it dives into a tunnel.',
      ],
      [
        'Faster, but not a train',
        'Small test vehicles on short tracks went faster without passengers: one in China, of about a tonne, reached 800 km/h.',
      ],
      ['On wheels', 'The fastest train on rails is a French TGV: 574.8 km/h on 3 April 2007.'],
    ],
    sources: [
      'JR Central, annual report 2025: 603 km/h, 4,064 km in one day, floats 10 cm',
      `${GUINNESS}, fastest maglev train`,
      'trafficnews.jp, April 2015: 10:48 in Japan, 10.8 seconds above 600 km/h',
      'Wikipedia, L0 Series: seven cars, people on board, line, size of the cars',
      'Alstom, news release of 3 April 2007: the TGV',
    ],
    also: 'japan train magnetic levitation shinkansen scmaglev',
  },
  {
    id: 'car',
    name: 'Yangwang U9 Xtreme',
    short: 'U9 Xtreme',
    inText: { name: 'the Yangwang U9 Xtreme', short: 'the U9 Xtreme' },
    kind: 'ground',
    speed: 503.17 * KMH,
    official: '503.17 km/h',
    measured: 'the ground',
    title: 'The fastest car that you can buy',
    when: '1 November 2026',
    who: 'Marc Basseng',
    size: 4.97,
    record:
      'An electric car from China, on a closed motorway in the desert of the emirate of Abu Dhabi. On 1 November 2026 Marc Basseng drove it at 503.17 km/h, in one direction. No production car has been faster.',
    reach: 'The closed part of the road was 10 km long. At full speed that is 72 seconds.',
    truly:
      'No. It needs a road under its wheels. To leave the Earth, it would have to be about eighty times as fast.',
    facts: [
      [
        'Swept first',
        'The desert is next to the road, so the sand had to be swept off before the runs.',
      ],
      [
        'Four motors',
        'Together they give 2,220 kW, almost 3,000 horsepower. Only 30 of these cars will be built.',
      ],
      [
        'There and back',
        'Averaged over both directions, the record of a production car is still 455.3 km/h, by an SSC Tuatara in January 2021.',
      ],
    ],
    sources: [
      `${GUINNESS}, highest speed by a production car in a single-direction run: 503.17 km/h`,
      'BYD, news releases of 2026: motors, number of cars, the road and how it was swept',
      'Gulf News, October 2026: where and when that road was closed',
      'SSC North America: 455.3 km/h on average',
      'completecar.ie: size',
    ],
    also: 'electric hypercar byd production car fastest road',
  },
];

const byId = new Map(machines.map((machine) => [machine.id, machine]));
export const machineById = (id: MachineId): Machine => byId.get(id)!;
export const isMachine = (id: string | null | undefined): id is MachineId =>
  byId.has(id as MachineId);
