"""The Move Library: dances and steps from many traditions, written so a video model can be told what to do and a choreographer can plan with them.

Each move has where it comes from, the tempo it lives at, how much energy it has, and three plain-language descriptions: the pose it starts in, the motion across the counts, and the pose it
ends in (the pose-to-pose pipeline draws the start and the end as pictures and asks the video model to move between them). Descriptions are general on purpose: they say what a camera
sees (which body parts do what, how it feels on the beat) and do not claim to be a score or a lesson.

Honesty about what this is: these entries were drafted from general knowledge and are NOT reviewed by dancers from each tradition. `confidence` is "known" for steps that are widely documented
and described here in broad strokes, and "draft" for steps described less surely. Moves with `restricted=True` belong to ceremonial or sacred settings: they are shown for reference, left out
of automatic planning, and should be used only with the permission and guidance of people of that tradition. Anyone can add or correct moves (Dance Studio, Add a move), and a correction
always wins over this file.
"""
from __future__ import annotations

TRADITIONS = [
    # id, name, region, bpm range, feel, note
    ("afrobeats", "Afrobeats (Nigeria and Ghana)", "West Africa", (95, 118), "4/4 with swung, syncopated percussion; the groove sits low and loose, with the bounce on the off-beats", "Social dances born at parties and in videos; playful, personal and quick to change."),
    ("nigerian-traditional", "Nigerian traditional and cultural", "West Africa", (90, 130), "Drum-led, call and response; patterns repeat and build with the drummer", "Many of these belong to communities and occasions; learn them from people of that culture."),
    ("amapiano-sa", "Amapiano, gqom and South African street", "Southern Africa", (108, 130), "Log-drum bass and shakers at about 112 BPM (amapiano), harder and darker at 125 to 130 (gqom)", "Urban South African styles; Pantsula and gumboot come from township and mining history."),
    ("west-africa-social", "West African social and coastal", "West Africa", (90, 130), "Rolling hand-drum rhythms and bright guitar; hips and feet carry the beat", "From Senegal, Ghana, Côte d'Ivoire and neighbours."),
    ("central-africa", "Central African: rumba, soukous, kuduro, kizomba", "Central Africa", (85, 140), "From slow, close kizomba to fast, sharp kuduro; hip circles and quick footwork", "Congolese, Angolan and the wider lusophone and francophone worlds."),
    ("east-africa", "East African", "East Africa", (90, 125), "Swaying coastal rhythms; shoulders and hips lead", "Swahili coast and inland traditions."),
    ("neo-soul", "Neo-soul and R&B", "United States and beyond", (60, 100), "Slow to mid tempo, behind-the-beat, warm and unhurried; the body breathes with the groove", "Intimate and expressive: small, controlled movement reads as confidence."),
    ("hip-hop", "Hip-hop and street", "United States and beyond", (80, 115), "Bounce on the beat, with sharp accents and stops", "A large family of social and competitive styles."),
    ("dancehall-caribbean", "Dancehall, soca and Caribbean", "Caribbean", (80, 160), "Dancehall riddims about 90 to 105 BPM; soca fast and joyful at 120 to 160", "Waist and hip work, and crew moves with names."),
    ("latin", "Latin social dances and reggaeton", "Latin America and Spain", (80, 190), "Clave-based salsa, steady cumbia, smooth bachata, driving merengue, dembow reggaeton", "Partner traditions that also work solo and in groups."),
    ("south-asian", "South Asian: bhangra, garba, Bollywood and classical", "South Asia", (90, 160), "Dhol-driven bhangra, circle garba, film hook steps", "Classical forms need years of training; here they are only gestured at."),
    ("k-pop", "K-pop and idol choreography", "Korea", (90, 150), "Tight unison, sharp point choreography and formation changes", "Precision is the style: everyone hits the same pose on the same count."),
    ("jazz-contemporary", "Jazz, contemporary and ballet-based", "Concert dance", (60, 140), "Lyrical to sharp; extension, turns and floor work", "Technical vocabulary that supports a story."),
    ("swing-funk-disco", "Swing, funk, soul and disco", "United States", (100, 140), "Swung and syncopated, from the 1920s to the 1970s", "Retro looks that read at once on camera."),
    ("house-club", "House and club", "Global", (118, 135), "Four on the floor with a steady kick; the feet shuffle and the upper body pulses", "Dance-floor moves for a crowd."),
    ("middle-east", "Middle Eastern and North African", "Middle East and North Africa", (80, 130), "Rhythms in 2/4, 4/4 and 9/8; hips, shoulders and line dances", "Regional dances have strong local meaning."),
]

_RAW = []


def M(id, name, trad, bpm, energy, counts, start, motion, end, note="", tags="", conf="known", restricted=False, mode="both"):
    _RAW.append({"id": id, "name": name, "tradition": trad, "bpm": list(bpm), "energy": energy, "counts": counts, "start_pose": start, "motion": motion, "end_pose": end,
                 "note": note, "tags": [t for t in tags.split() if t], "confidence": conf, "restricted": restricted, "mode": mode})


# ---------------------------------------------------------------- Afrobeats
M("shaku-shaku", "Shaku Shaku", "afrobeats", (95, 118), 7, "8", "Standing tall, feet under the shoulders, elbows bent and hands low in front of the waist",
  "Quick alternating foot shuffles and small hops with soft knees, the arms bent and swinging side to side as if shaking out the rhythm, one hand then the other pointing and twirling, head loose, bouncing on every beat",
  "Weight on one foot, the opposite hand pointing forward at chest height, chin up and smiling", "Became a Nigerian party staple around 2016; fun and informal.", "signature footwork arms")
M("zanku", "Zanku (Legwork)", "afrobeats", (95, 120), 9, "8", "Loose and low, knees bent, arms hanging relaxed",
  "Rapid, rubbery leg flails: the knees and feet kick out and shake in quick bursts while the upper body stays loose, arms flicking, the whole body bouncing on the beat",
  "A freeze on one bent leg with the other foot lifted, arms out for balance", "From Lagos street dance; fast, funny and athletic.", "signature footwork")
M("azonto", "Azonto", "afrobeats", (100, 125), 7, "8", "Hips loose, elbows bent at the sides, knees soft",
  "Hands act out everyday things in time with the beat (washing, driving, boxing, cooking) while the hips sway side to side and the feet shuffle and step; the face joins in with the story",
  "A pose that finishes the gesture, hands mid-action and hips tilted, eyebrows raised", "Born in Ghana in the late 2000s and carried across West Africa and the diaspora.", "signature arms hips")
M("shoki", "Shoki", "afrobeats", (100, 125), 7, "8", "Standing with feet apart, fists loosely closed",
  "The fists circle and turn in front of the body as if winding something, the shoulders rock and the hips sway, with small steps side to side on the beat",
  "One fist raised near the shoulder, the other low, weight shifted to one side", "Popular in Nigeria around 2012 to 2014.", "arms hips", "draft")
M("alkayida", "Alkayida", "afrobeats", (100, 125), 6, "8", "Upright, arms relaxed at the sides",
  "The arms swing and sweep across the body in wide, easy arcs while the shoulders roll and the feet step side to side; the movement is flowing and proud",
  "Arms open to one side in a long line, chin lifted", "Takes its flavour from northern Nigerian styles.", "arms", "draft")
M("skelewu", "Skelewu", "afrobeats", (100, 120), 6, "8", "Relaxed stance, hips soft, arms low",
  "A slinking hip sway with quick legwork underneath, the shoulders dipping on alternate beats and the hands waving low",
  "Hips tilted to one side with one hand held out, a knowing look", "Associated with the 2013 Davido song of that name.", "hips footwork", "draft")
M("buga-pose", "The Buga hand and hip", "afrobeats", (95, 115), 5, "4", "Easy stance, one hand at the hip",
  "One hand lifts and waves above the head in a slow roll while the hips sway and the shoulder dips; relaxed, sunny and effortless",
  "One arm up, the other hand at the hip, a small smile", "A signature of recent Nigerian pop videos.", "arms hips", "draft", mode="solo")
M("legwork-bounce", "Afrobeats bounce", "afrobeats", (95, 118), 4, "8", "Feet apart, knees bent, arms loose",
  "A relaxed knee bounce on every beat with the shoulders swinging gently in opposition; the hands cup and open in front of the chest in time",
  "Settled in the bounce with one hand open at chest height", "The groove under many named steps: low, loose and always on the beat.", "groove")
M("catwalk-step", "Afro catwalk", "afrobeats", (90, 115), 5, "8", "Head high, shoulders back, one foot in front of the other",
  "A confident walk with the hips leading, each step placed on the beat with a small pause on the downbeat, arms swinging and a turn of the head to camera",
  "Hand on hip, chin tilted, the weight on the back foot", "Fashion-and-music-video staple; reads clearly in a wide tracking shot.", "walk hips", mode="both")
M("gele-fling", "Head-tie flourish", "afrobeats", (90, 115), 4, "4", "Standing tall with one hand lifting to the head-tie",
  "The hand lightly touches and adjusts the head-tie on the beat while the shoulders dip and the other hand sweeps out; a proud, playful gesture",
  "Hand resting at the crown, elbow lifted, a smile", "Used in celebration scenes; adapt to the character's own style.", "arms gesture", "draft")
# ---------------------------------------------------------------- Nigerian traditional and cultural
M("atilogwu", "Atilogwu", "nigerian-traditional", (100, 140), 9, "8", "A line of dancers, knees bent, arms bent at the sides",
  "Rapid, acrobatic footwork with quick shoulder and arm movements and sudden jumps or spins, the dancers moving in tight sync with the drums",
  "The whole line frozen in a low pose with arms out", "An Igbo ensemble dance, energetic and showy.", "group footwork", mode="group")
M("ekombi", "Ekombi", "nigerian-traditional", (95, 125), 6, "8", "A group in a gentle line, knees soft, hands near the hips",
  "A swaying, hip-led dance with soft stepping and flowing arm movement, the dancers rocking in time with the rhythm",
  "Everyone swaying to one side with arms lifted and soft", "A cultural dance of the Efik people of the Cross River region, graceful and welcoming.", "group hips", "draft", mode="group")
M("swange", "Swange", "nigerian-traditional", (110, 135), 8, "8", "Dancers standing in a loose circle, shoulders relaxed",
  "A lively dance with quick shoulder shakes, big arm swings and bouncing steps in time with the drums, the dancers circling and facing each other",
  "A held, joyful pose with arms wide", "Associated with the Tiv people of central Nigeria.", "group shoulders", "draft", mode="group")
M("dundun-sway", "Talking-drum sway", "nigerian-traditional", (95, 130), 6, "8", "Standing with the weight forward, shoulders loose",
  "The shoulders and chest answer the drummer's calls with sharp pulses and drops, the feet stepping small and quick underneath",
  "A pose on the last drum accent, chest lifted, head turned toward the drummer", "A Yoruba drum tradition whose dancers answer the drum; learn the real calls from a drummer.", "call-and-response", "draft")
M("bata-step", "Bata", "nigerian-traditional", (110, 140), 8, "8", "Dancers facing the drummers, upper body lifted",
  "Sharp footwork and shoulder movement tied to the three bata drums",
  "A frozen accent facing the drummers", "A Yoruba ceremonial drum dance with deep religious meaning. Shown for reference only: use with the permission and guidance of practitioners.", "ceremonial", "draft", restricted=True)
M("sato-march", "Hausa celebration step", "nigerian-traditional", (95, 120), 5, "8", "Upright, chin up, arms close to the body",
  "Proud, measured stepping with a rhythmic sway of the shoulders and chest, hands moving in small precise gestures",
  "Standing tall, one hand lifted in greeting", "Northern Nigerian celebration styles are varied; a draft sketch only.", "walk shoulders", "draft")
# ---------------------------------------------------------------- Amapiano, gqom, South African
M("gwara-gwara", "Gwara Gwara", "amapiano-sa", (108, 128), 8, "8", "Feet together, arms bent in front of the chest",
  "The arms swing in big alternating arcs across the body while the knees dip and the feet step and twist, the whole body rocking on the beat",
  "One arm swung high across the body, knees bent, a wide grin", "From South Africa, popularised by Busta 929 and DJ Bongz around 2016, and a staple of amapiano videos.", "signature arms footwork")
M("pantsula-spin", "Pantsula footwork", "amapiano-sa", (110, 130), 9, "8", "Crouched low with one knee forward and hands loose",
  "Sharp, stomping footwork with quick slides and a spin on one foot, each stop crisp and dramatic, the dancers hitting poses on the beat",
  "A freeze in a wide-legged crouch with one hand raised", "Pantsula grew in Black South African townships as a dance of style and resistance.", "signature footwork")
M("vosho", "Vosho", "amapiano-sa", (108, 118), 6, "8", "Hands on the knees, a slight crouch",
  "A bounce with the knees while the hips circle and the hands slide from the knees to the thighs, the movement low and relaxed",
  "Upright with both palms opened out", "A common amapiano move; easy to follow and good for groups.", "groove hips", "draft", mode="both")
M("gqom-stomp", "Gqom stomp", "amapiano-sa", (122, 132), 9, "8", "Feet apart, arms bent",
  "Heavy stamps and quick knee drops hit on the dark, loud kicks, the shoulders locked and the upper body rocking",
  "A stamp with a fist held at the chest", "Gqom comes from Durban: hard, dark and repetitive.", "footwork stomp", "draft")
M("log-drum-sway", "Log-drum sway", "amapiano-sa", (108, 118), 4, "8", "Easy standing, shoulders low",
  "A slow sway from side to side with the knees dipping on the deep log-drum notes and the hands gliding with the groove",
  "Settled into the sway with a half-smile", "Amapiano's deep log-drum bass invites unhurried, grounded movement.", "groove")
M("gumboot", "Gumboot dance", "amapiano-sa", (100, 130), 8, "8", "Dancers in a line in rubber boots, knees bent",
  "The dancers slap their boots and thighs and stamp in rhythm, making percussion with their own bodies, in tight unison",
  "A single synchronised stamp and a freeze", "Developed by mine workers who used it to communicate; deserves respectful telling.", "group stomp", mode="group")
M("indlamu", "Indlamu", "amapiano-sa", (100, 140), 9, "8", "Warriors in a group, one leg raised",
  "High stamping kicks and powerful, synchronised footwork",
  "A frozen high kick", "A Zulu ceremonial dance with deep cultural meaning. Shown for reference only: use with the permission and guidance of the community.", "ceremonial", "draft", restricted=True, mode="group")
M("isicathamiya-step", "Isicathamiya glide", "amapiano-sa", (70, 100), 3, "8", "A choir in neat rows, weight on the toes",
  "Soft, gliding steps on the toes in unison, the arms moving in small gestures, tall and quiet",
  "Everyone still, hands folded", "Isicathamiya is a Zulu a cappella tradition; the step is a sketch.", "group glide", "draft", mode="group")
# ---------------------------------------------------------------- West African social and coastal
M("sabar-step", "Sabar", "west-africa-social", (110, 160), 10, "8", "Dancers in a ring around the drummers, low and ready",
  "Fast, explosive footwork with big hip throws and arm flings in response to the drum calls",
  "A freeze with one arm flung out", "A drum-led Senegalese dance; learn the rhythms from drummers.", "footwork call-and-response", "draft")
M("coupe-decale", "Coupé-Décalé", "west-africa-social", (110, 135), 8, "8", "Light on the feet, hands loose at the hips",
  "A bouncy, sliding step with sharp shoulder and hip accents, the hands playing with imaginary notes or a phone, a cocky swagger",
  "A pose with one hand to the ear, chin lifted", "From Côte d'Ivoire's night clubs of the early 2000s; flashy and playful.", "signature swagger")
M("kpanlogo", "Kpanlogo", "west-africa-social", (100, 130), 7, "8", "Standing relaxed, knees soft, arms loose",
  "Swaying hip movements with a quick step pattern, the dancers moving together to the drums and clapping on the offbeats",
  "A pose leaning into the rhythm with palms open", "A Ghanaian social dance from the Ga people.", "group hips", "draft")
M("adowa", "Adowa", "west-africa-social", (90, 120), 4, "8", "Dancers seated or standing in a graceful line",
  "Slow, dignified movements with symbolic hand gestures, the footwork small and the upper body telling the story",
  "A graceful held gesture", "An Akan ceremonial and funeral dance whose gestures carry meaning. Shown for reference only: use with permission and guidance.", "ceremonial", "draft", restricted=True)
M("mbalax-bounce", "Mbalax bounce", "west-africa-social", (100, 140), 8, "8", "Upright with knees loose",
  "Quick footwork and hip movement locked to the tama and sabar drumming, the arms flicking and the shoulders shaking",
  "A pose frozen on a drum break", "Senegalese pop music built on sabar rhythms.", "footwork", "draft")
M("highlife-step", "Highlife step", "west-africa-social", (95, 125), 5, "8", "Smart posture, hands loose at the sides",
  "A smooth side-to-side step with a light bounce and a gentle hip sway, the shoulders loose, elegant and easy",
  "A relaxed pose with one hand held out", "Highlife's guitar-and-horns sound goes with a more dapper, friendly dance.", "groove", "draft")
# ---------------------------------------------------------------- Central Africa
M("ndombolo", "Ndombolo", "central-africa", (110, 140), 9, "8", "Feet apart, hips loose, knees bent",
  "Fast, circling hip movement with the legs bent and bouncing and the upper body staying upright, the dancers hitting a sharp pose on the guitar breaks",
  "A freeze with hips pushed out and arms wide", "From the Congo; high energy and playful.", "signature hips")
M("soukous-footwork", "Soukous footwork", "central-africa", (110, 140), 8, "8", "Light on the toes, arms loose",
  "Quick, light steps with a swaying hip and a flow from one pose to the next, the arms swinging gently",
  "A balanced pose on one foot", "Congolese rumba's faster, guitar-driven relative.", "footwork")
M("kuduro", "Kuduro", "central-africa", (130, 150), 10, "8", "Low stance, shoulders tight",
  "Jerky, high-speed movement with sharp kicks, stutter steps and spins, the body going stiff then loose in an instant",
  "A frozen cut-off with one leg out", "Angolan dance that began on the streets of Luanda; hard-hitting and quick.", "footwork signature")
M("kizomba-basic", "Kizomba basic", "central-africa", (85, 100), 3, "8", "A couple in a close embrace, knees soft",
  "A slow, grounded walk with the hips moving in a smooth figure-eight, the partners moving as one body",
  "Held in the embrace, foreheads close", "From Angola; a close, slow partner dance.", "partner glide", "known", mode="group")
M("semba-step", "Semba", "central-africa", (95, 115), 6, "8", "Partners facing each other, a small bounce",
  "A playful bouncing step with the partners circling and the hips rolling to a lively rhythm",
  "A joyful pose, hands clasped", "The Angolan root of kizomba and a more playful cousin.", "partner groove", "draft", mode="group")
M("rumba-congolaise", "Congolese rumba sway", "central-africa", (90, 120), 4, "8", "Standing with one knee soft, arms relaxed",
  "A gentle hip roll with a slow side-to-side step and an easy shoulder movement, relaxed and romantic",
  "A pose in the middle of a hip roll with a smile", "A graceful, flowing cousin of the faster soukous.", "hips groove")
# ---------------------------------------------------------------- East Africa
M("chakacha", "Chakacha", "east-africa", (100, 125), 6, "8", "Standing with knees bent, hands light on the hips",
  "Rolling hips and a gentle sway with the arms lifting and the shoulders moving, in a flowing rhythm",
  "A hip tilted with one arm high", "A coastal Swahili dance with strong hip movement.", "hips", "draft")
M("adumu", "Adumu", "east-africa", (80, 110), 7, "8", "Men in a circle, standing tall with arms at the sides",
  "Each dancer jumps straight up in turn, keeping the body straight, in a rising rhythm",
  "A frozen leap", "A Maasai ceremonial jumping dance. Shown for reference only: use with the permission and guidance of the community.", "ceremonial", "draft", restricted=True, mode="group")
# ---------------------------------------------------------------- Neo-soul
M("neo-head-nod", "Head-nod groove", "neo-soul", (60, 100), 2, "8", "Standing relaxed, weight over one hip, eyes half closed",
  "A slow nod on the beat, with the shoulders dropping slightly and the hands loosely moving, never rushing",
  "A relaxed tilt of the head with a faint smile", "The smallest, most confident move in the library.", "groove")
M("neo-shoulder-sway", "Shoulder sway", "neo-soul", (60, 100), 3, "8", "Feet hip-width apart, arms soft",
  "The shoulders sway slowly from side to side as the weight transfers from foot to foot, the hands brushing the thighs",
  "Weight settled to one side, shoulders down", "The body breathes with the groove.", "groove")
M("neo-step-touch", "Step-touch with sweep", "neo-soul", (65, 100), 3, "8", "Standing with hands low",
  "A slow step-touch to each side while one hand sweeps through the air, as though painting the sound",
  "One hand lifted and open", "A staple of soulful live performance.", "groove arms")
M("neo-hip-roll", "Slow hip roll", "neo-soul", (60, 95), 4, "8", "Feet apart, knees slightly bent",
  "A slow hip circle with the upper body quiet and the hands trailing the movement, slightly behind the beat",
  "Hips tilted to one side, a calm look", "Sensual and understated; keep it tasteful for the story.", "hips groove", mode="solo")
M("neo-wave", "Slow body wave", "neo-soul", (60, 100), 4, "8", "Standing tall, arms out slightly",
  "A slow wave rolls from the chest through the stomach to the hips, the arms following in a gentle ripple",
  "Back in a straight line with arms low", "A long, smooth movement that suits close shots.", "wave", "known")
M("neo-snap-sway", "Finger-snap sway", "neo-soul", (65, 100), 3, "8", "Casual stance, one hand lifted",
  "Finger snaps on the back-beat with a loose sway and a small step, the head tilted, the mouth moving along with the lyric",
  "The hand frozen mid-snap, a small smile", "A performer's move: it keeps the singing visible.", "groove singer")
M("neo-mic-reach", "The mic reach", "neo-soul", (60, 100), 3, "8", "Holding the mic at the chin with one hand",
  "The free hand reaches out and in on the long notes, the body leaning slightly back on the high notes",
  "Eyes closed, head back, mic at the lips", "A singer's gesture for a long phrase.", "singer", mode="solo")
M("neo-soul-train-strut", "Strut down the line", "neo-soul", (80, 110), 5, "8", "Head high, shoulders back, a wide smile",
  "A confident strut down a double line of friends, each step landing on the beat with a shoulder shimmy, the others clapping on the back-beat",
  "A pose at the end of the line, arms wide", "From Soul Train, the 1970s American TV dance show.", "walk group", mode="both")
M("neo-lean-back", "Lean-back groove", "neo-soul", (60, 100), 3, "8", "Leaning on a wall or a chair, relaxed",
  "A slow shoulder rock with the head and chest leaning back on each phrase, the hands tapping the beat",
  "Fully reclined, eyes on the camera", "Suits a seated or leaning moment in a quiet verse.", "groove")
M("neo-breath-lift", "The breath lift", "neo-soul", (60, 90), 2, "8", "Standing with arms low and eyes closed",
  "The chest rises on a slow breath with the arms lifting out and the head tipping back, then settles on the exhale",
  "Open arms and a peaceful face", "A moment of release for a hook.", "gesture")
M("neo-figure-eight", "Figure-eight sway", "neo-soul", (65, 100), 3, "8", "Feet apart, hips soft",
  "The hips trace a slow figure-eight as the weight shifts, the arms following in long, easy lines",
  "Rested in the middle of the eight with a relaxed face", "Smooth and continuous; good in a wide shot.", "hips groove")
M("neo-two-step", "Soulful two-step", "neo-soul", (70, 105), 4, "8", "Hands loose, shoulders easy",
  "A side-to-side two-step with a slight dip, the arms swinging gently and a head nod on the back-beat",
  "Mid-step, one palm turned up", "A friendly, easy way to move to a mid-tempo groove.", "groove")
# ---------------------------------------------------------------- Hip-hop and street
M("hh-two-step", "Bounce and two-step", "hip-hop", (80, 110), 5, "8", "Knees bent, a slight lean forward",
  "A steady bounce on every beat with a step to each side on the two and the four, the arms swinging loosely",
  "A freeze on the back-beat, chin up", "The base of most hip-hop movement.", "groove")
M("running-man", "Running man", "hip-hop", (90, 120), 7, "8", "Standing tall with arms bent",
  "The feet slide back one after another while the knees lift, as if running in place, the arms pumping",
  "A balanced pose on one foot with the knee up", "A classic 1980s and 1990s move that still pops.", "signature footwork")
M("body-wave-hh", "The wave", "hip-hop", (85, 120), 6, "8", "Arms out to the sides, shoulders level",
  "A wave of movement travels along the arms from one hand across the chest to the other, the dancers rising and falling in turn",
  "Arms extended straight and still", "A gesture that works in a group line.", "arms wave", "known", mode="both")
M("top-rock", "Top-rock", "hip-hop", (85, 115), 6, "8", "Upright, light on the feet",
  "A loose, stepping rock from foot to foot with swinging arms and a sharp turn of the head",
  "A low stance ready to drop", "The standing opening of a breaking round.", "footwork")
M("six-step", "Six-step", "hip-hop", (85, 115), 8, "8", "Hands on the floor in a low crouch",
  "The dancer circles the legs around the hands in six quick steps, the weight on the hands and the feet sliding in a loop",
  "A frozen crouch with one leg out", "A breaking floor move; it needs open space and a wide shot.", "floor signature", "known", mode="solo")
M("dougie", "The lean-back Dougie", "hip-hop", (75, 105), 5, "8", "Relaxed stance, hands near the head",
  "A slow lean from side to side with the arms sweeping in front of the head and the knees bouncing",
  "A freeze mid-lean with a cool smile", "Popular around 2007 and 2008.", "arms groove", "draft")
M("chest-pop", "Chest pop and freeze", "hip-hop", (85, 120), 6, "4", "Standing, arms at the sides",
  "The chest and shoulders hit sharp pops on the beat, each followed by a still freeze with the arms crossed",
  "Arms crossed, chest lifted, eyes down", "A neat, hard accent for a chorus line-up.", "accent", "known")
M("cabbage-patch", "Cabbage Patch", "hip-hop", (95, 115), 5, "8", "A slight crouch with fists at the shoulders",
  "The arms circle in front of the body as if stirring a pot while the hips circle in the opposite direction",
  "Fists up, hips out, grinning", "A 1980s throwback with a smile.", "retro arms", "known")
# ---------------------------------------------------------------- Dancehall, soca, Caribbean
M("wining", "Wining", "dancehall-caribbean", (80, 160), 6, "8", "Feet apart, knees bent, hands on the thighs or in the air",
  "A slow, controlled circle of the waist with the upper body steady, the hips rolling on the beat",
  "Settled low with the hips tilted", "A core Caribbean skill, used across dancehall, soca and calypso.", "hips groove")
M("dutty-wine", "Dutty Wine", "dancehall-caribbean", (90, 110), 8, "8", "Standing with the weight on one leg, arms out",
  "A bouncing step with the legs kicking out and in, the arms moving in loose circles, the whole body bobbing",
  "A pose with arms thrown wide", "Made popular in Jamaica around 2010.", "signature footwork", "draft")
M("bogle", "Bogle", "dancehall-caribbean", (90, 110), 6, "8", "Knees bent, body low, hands on the knees",
  "A loose, bobbing movement with the knees bending and the shoulders circling, light on the toes",
  "Hands on knees, looking up", "A classic Jamaican dance, with its own history.", "footwork", "draft")
M("soca-jump", "Soca jump and wave", "dancehall-caribbean", (120, 160), 9, "8", "Standing tall with both arms up",
  "Joyous jumping with the arms waving above the head, the whole group jumping on the downbeat",
  "A leap with arms high", "The carnival move: big, shared and loud.", "group signature", mode="group")
M("whine-and-dip", "Whine and dip", "dancehall-caribbean", (90, 140), 7, "8", "Feet apart, knees soft",
  "The waist circles, then the dancer sinks low and rises, the arms following the movement",
  "Low in the dip with a grin", "A showy move of the dancehall floor.", "hips", "draft")
M("dancehall-pose", "Dancehall pose and point", "dancehall-caribbean", (90, 105), 5, "4", "Weight on one hip, one arm up",
  "A cool bounce with a point toward the camera and a hip bump on the beat",
  "A pointed pose with a cocked eyebrow", "A way to introduce a dancer on a beat.", "accent", "known")
M("tabanca-sway", "Tabanca sway", "dancehall-caribbean", (90, 130), 4, "8", "Hands on the heart, a soft expression",
  "A slow sway with the hands pressed to the chest, expressing longing in time with the music",
  "Hands clasped to the chest", "A soca-flavoured expression of heartbreak.", "gesture", "draft")
# ---------------------------------------------------------------- Latin
M("salsa-basic", "Salsa basic step", "latin", (150, 190), 6, "8", "Standing with weight on one foot",
  "A forward-and-back step across eight counts, with a pause on the fourth and eighth beats, the hips following the step",
  "A pose on the pause with the arms lightly open", "The basic of the salsa partner dance.", "partner footwork", "known")
M("bachata-basic", "Bachata basic", "latin", (110, 135), 4, "8", "A couple in a close hold",
  "A slow side step on counts one to three with a hip pop and a tap on count four, the hips moving smoothly",
  "A tap and a hip pop, held close", "A romantic Dominican partner dance.", "partner groove", "known", mode="group")
M("cumbia-step", "Cumbia step", "latin", (80, 115), 4, "8", "Dancing with a gentle forward lean",
  "A small, shuffling step with a sway and a smooth turn, the arms flowing, the movement round and easy",
  "A turn finishing with one hand out", "A Colombian folk dance, gentle and steady.", "groove")
M("merengue-march", "Merengue march", "latin", (120, 180), 7, "8", "Light and quick on the feet",
  "A marching, hip-driven step with quick weight changes and a rolling hip, lively and joyful",
  "A pause in a wide stance", "From the Dominican Republic: simple, fast and fun.", "footwork")
M("reggaeton-dembow", "Dembow bounce", "latin", (88, 100), 7, "8", "Knees bent, hips low",
  "A bounce on the dembow pulse with the hips rocking and the hands loose, the movement low and rhythmic",
  "Hips low and a hand in the air", "Reggaeton's heartbeat; keep it tasteful to the story.", "hips groove")
M("cha-cha-lock", "Cha-cha lock step", "latin", (110, 130), 5, "8", "Weight on one foot, hip out",
  "Two slow steps and three quick ones with a cha-cha-cha lock, the hips swivelling, the arms swinging gently",
  "A final step locked, the hips swivelled", "A playful classic.", "partner footwork", "known")
M("salsa-spin", "Salsa spin", "latin", (150, 190), 7, "4", "Weight on the left foot, hand raised",
  "A quick turn on the ball of the foot with the arm over the head, finishing in a sharp stop",
  "Facing front with a hand raised", "A showy turn for a chorus.", "spin", "known")
# ---------------------------------------------------------------- South Asian
M("bhangra-shoulder", "Bhangra shoulder lift", "south-asian", (100, 130), 9, "8", "Feet apart, one arm raised and the other low",
  "The arms lift in turn above the shoulders as if holding a drum, with a bouncing step and a bright smile",
  "Both arms up in a triumphant V", "From Punjab: exuberant, with a dhol rhythm.", "signature arms")
M("bhangra-dumhal", "Bhangra dumhal", "south-asian", (100, 130), 9, "8", "A line of dancers, shoulders level",
  "The group steps and bounces, the shoulders and arms lifting together in a joyful pattern on the dhol",
  "The group frozen with arms up", "A Punjabi folk dance of celebration, usually danced by a group.", "group", "draft", mode="group")
M("garba-circle", "Garba circle", "south-asian", (110, 150), 7, "8", "Dancers in a circle, hands at shoulder height",
  "The group claps and steps in a ring, turning and clapping on the beat in a smooth repeated pattern",
  "The circle opening with arms wide", "Gujarati folk dance for celebration; the circle is the heart of it.", "group circle", "draft", mode="group")
M("kathak-chakkar", "Chakkar", "south-asian", (80, 140), 7, "4", "One foot in front, arms in a gentle curve",
  "A series of fast, controlled spins with the arms in a graceful shape and the head spotting a point",
  "A balanced stop on one foot with the arms framed", "A move from classical Kathak, which takes years to learn; this is a sketch only.", "spin", "draft", mode="solo")
M("bollywood-hook", "Bollywood hook step", "south-asian", (100, 130), 7, "8", "Standing with a bright expression",
  "A sweeping arm movement with a side step and a head tilt, the face expressive and the arms drawn in wide arcs",
  "A framing pose with a smile", "Film dance leans on a signature hook step repeated with the chorus.", "signature arms")
M("bhangra-shoulder-shake", "Shoulder shake", "south-asian", (95, 125), 6, "8", "A relaxed chest and one raised arm",
  "A quick shake of the shoulders with a bounce, the hands lifting and falling like a drummer's",
  "The shoulders still, one hand up", "A smaller, sharper version of the bhangra shoulder moves.", "arms", "draft")
M("lavani-sway", "Lavani sway", "south-asian", (110, 150), 7, "8", "Standing with expressive hands and eyes",
  "A rhythmic hip sway with quick footwork and expressive gestures, in time with the dholki",
  "A pose with a sparkling smile", "A Maharashtrian folk form, lively and flirty.", "hips", "draft")
# ---------------------------------------------------------------- K-pop and idol
M("kpop-point", "Point choreography", "k-pop", (95, 140), 8, "4", "Standing in formation, a sharp posture",
  "A sequence of precise arm and hand points on each beat with a matching head turn, the dancers perfectly in unison",
  "A frozen pose with the arm extended", "The idol group signature: every move is a hit.", "signature unison", mode="group")
M("kpop-formation", "Formation switch", "k-pop", (95, 140), 7, "8", "A line of dancers",
  "On the beat the dancers cross in a clean change from one formation to another, the arms and legs keeping sharp",
  "A new formation held", "The way idol videos build movement into the space.", "group formation", mode="group")
M("kpop-heart", "Hand heart and wave", "k-pop", (100, 130), 4, "4", "Standing with a sweet smile",
  "The hands form a small heart toward camera and open into a wave, the head tilting on the beat",
  "The heart raised near the cheek", "A fan-service gesture; it needs a medium shot.", "gesture", "known")
M("kpop-slow-roll", "Slow-motion wave", "k-pop", (85, 120), 5, "8", "A line standing close",
  "A wave of movement slows through the line, each dancer moving a half-beat after the last, the arms drawn in slow motion",
  "The line reset", "A trick of unison played out in the staggered timing.", "group wave", "known", mode="group")
M("kpop-power-stomp", "Power stomp", "k-pop", (110, 150), 9, "4", "Feet together, arms at the sides",
  "A strong stomp and drop with the whole group, the arms cutting through the air",
  "A planted pose with a hard look", "The chorus moment: all together and hard.", "group accent", mode="group")
# ---------------------------------------------------------------- Jazz, contemporary
M("jazz-walk", "Jazz walk", "jazz-contemporary", (80, 130), 5, "8", "Standing tall with the weight forward",
  "A walk with the hips leading, the arms swinging in opposition and a sharp turn of the head on each fourth step",
  "A pose with hands at the hips, chin up", "A staple of stage and screen.", "walk")
M("pas-de-bourree", "Pas de bourrée", "jazz-contemporary", (70, 120), 4, "4", "Weight on one foot, the other crossed behind",
  "Three quick steps crossing behind, to the side and in front, used to change direction, the arms in a soft arc",
  "A balanced finish on one foot", "A ballet connecting step that appears in many styles.", "footwork", "known")
M("contemp-floor-reach", "Floor reach", "jazz-contemporary", (60, 110), 4, "8", "Kneeling on one knee",
  "The arms reach out and the torso curves in a slow release to the floor, then lifts in a long roll back up",
  "Reaching upward from the floor", "A contemporary dance moment for a vulnerable lyric.", "floor emotional", mode="solo")
M("fouette-turn", "Fouetté turns", "jazz-contemporary", (80, 130), 8, "8", "Standing on one leg with the arms framed",
  "A series of quick turns on one leg, the other leg whipping out and in, the arms opening and closing",
  "A finishing pose on one foot with arms up", "Technical and showy; it needs training and a safe floor.", "spin", "draft", mode="solo")
M("leap-split", "Leap", "jazz-contemporary", (80, 140), 8, "4", "A run-up with the weight forward",
  "A running leap with the legs stretched in a line and the arms flung wide, landing softly",
  "Landing with the arms out", "A showy moment; keep it safe and use a wide shot.", "leap", "known", mode="solo")
M("lyrical-arc", "Lyrical arc", "jazz-contemporary", (60, 100), 3, "8", "Standing with one arm raised",
  "The arm and torso sweep in a long arc through the body, the head following, the movement unhurried",
  "The arm extended with the torso arched", "A lyrical gesture that suits a ballad.", "gesture arms")
# ---------------------------------------------------------------- Swing, funk, disco
M("charleston", "Charleston", "swing-funk-disco", (100, 140), 8, "8", "Feet together, knees soft, arms at the sides",
  "The knees knock in and out while the feet kick forward and back and the arms swing in opposition, bright and bouncy",
  "A pose with one knee crossed", "A 1920s dance that has never gone away.", "retro signature footwork")
M("disco-point", "Disco point", "swing-funk-disco", (110, 130), 7, "4", "A wide stance with one arm raised",
  "One arm points diagonally up and across the body on the beat with the hips swivelling, then the other arm sweeps down",
  "The arm pointed up to the corner", "The 1970s film pose.", "retro signature")
M("funk-bounce", "Funk bounce", "swing-funk-disco", (90, 115), 6, "8", "A relaxed lean forward",
  "A bounce in the knees with the elbows pumping and the head nodding on the back-beat, always slightly behind",
  "A pocket pose, hands low", "The 1970s James Brown flavour of groove.", "groove")
M("twist", "The twist", "swing-funk-disco", (110, 135), 6, "8", "Standing tall, knees bent",
  "The hips twist from side to side while the arms swing in the opposite direction and the body lowers and lifts",
  "A low twist with a laugh", "Easy for anyone to join, from the early 1960s.", "retro hips")
M("soul-slide", "Soul slide", "swing-funk-disco", (95, 120), 7, "8", "Light on the toes",
  "A smooth slide with one foot, then a spin and a drop to one knee, in a classic stage-show style",
  "A kneeling finish with arms wide", "A homage to the 1960s soul revue.", "retro footwork", "draft", mode="solo")
M("swing-out", "Swing out", "swing-funk-disco", (110, 190), 8, "8", "A couple facing each other, hands joined",
  "A circular swing out with a step-step and a rock step, with the partners letting go and pulling together",
  "A moment of closeness before the next swing", "Lindy Hop's move: bouncy and sociable.", "partner swing", "known", mode="group")
# ---------------------------------------------------------------- House and club
M("jacking", "Jacking", "house-club", (118, 128), 7, "8", "Knees bent, torso loose",
  "The torso rolls forward and back in a wave on every beat while the feet shuffle and the arms follow, keeping an even groove",
  "The torso pushed forward with the arms low", "A Chicago house move.", "groove signature")
M("shuffle", "The shuffle", "house-club", (120, 135), 8, "8", "A light, springy stance",
  "The feet slide in a quick running-man style pattern, one foot and then the other, as the arms pump gently",
  "A balanced pose on one foot", "Melbourne shuffle and its cousins.", "footwork")
M("hands-up-pulse", "Hands-up pulse", "house-club", (120, 135), 7, "8", "A crowd with arms up",
  "A bounce with both arms pulsing above the head in time with the kick, the crowd moving as one",
  "Both arms raised, faces up", "A moment of release at a drop.", "group arms", "known", mode="group")
M("lofting", "Lofting", "house-club", (118, 130), 6, "8", "Light and low, one foot ahead",
  "A series of quick steps, kicks and spins low to the floor, the arms loose and the body moving in circles",
  "A low pose with a hand on the floor", "A New York house floor style.", "footwork floor", "draft", mode="solo")
# ---------------------------------------------------------------- Middle Eastern and North African
M("shimmy", "Shimmy", "middle-east", (80, 130), 6, "8", "Standing with knees soft",
  "A rapid, rhythmic shake of the shoulders or hips while the arms flow in graceful shapes and the feet step lightly",
  "A pose with the arms in a frame", "A belly-dance staple with many forms.", "hips shoulders")
M("hip-drop", "Hip drop", "middle-east", (80, 125), 5, "4", "A relaxed standing pose",
  "The hip drops sharply on a beat with a sudden stop, repeated across the rhythm, the arms moving in a smooth line",
  "A held, tilted hip", "A sharp accent in Middle Eastern dance.", "hips accent", "known", mode="solo")
M("dabke-line", "Dabke line step", "middle-east", (100, 130), 8, "8", "A line of dancers holding hands or shoulders",
  "The line steps and stamps in unison, each dancer's feet striking the ground in time as the leader twirls at the end",
  "The line frozen after a stomp", "A communal line dance of the Levant for celebrations.", "group stomp", "draft", mode="group")
M("raqs-sway", "Slow hip sway", "middle-east", (70, 110), 3, "8", "Standing with arms low",
  "A slow figure-eight with the hips and long, gliding arm lines, the face expressive",
  "A long, held arm line", "A gentle, elegant way to move with a slow melody.", "hips groove")

MOVES = _RAW
