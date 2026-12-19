-- Starting file, part 6: Learn starter content (6 HorseGPT courses with their lessons and quizzes, the glossary
-- quiz, and 2 starter patterns). Part 3 skipped these because the tables have author and barn columns; these rows
-- have none (HorseGPT's own content, no member data). The statements below are copied unchanged from section 6 of
-- the archived 20261217030000_horsegpt_wave5_learn.sql, which is where live's rows came from; on Dec 19 the rows
-- they make were checked equal to live's (same ids and text). Every insert skips rows already there, so on live
-- this part changes nothing.
insert into horsegpt.learn_courses (id, slug, title, summary, topic, level, status, published_at, sort) values
('a1e40000-0000-4000-8000-000000000001', 'barrel-racing-basics', 'Barrel racing basics',
 'The cloverleaf pattern, your position, rating and the pocket, slow work, and caring for a barrel horse.', 'barrel', 'beginner', 'published', now(), 10),
('a1e40000-0000-4000-8000-000000000002', 'reading-a-pedigree', 'Reading a pedigree',
 'How to read a horse''s family tree: sire, dam and damsire, registry papers, linebreeding, and what papers can''t tell you.', 'breeding', 'beginner', 'published', now(), 20),
('a1e40000-0000-4000-8000-000000000003', 'daily-health-check', 'Daily health check',
 'A five-minute check you can do every day: eating, drinking, manure, eyes, legs, feet, vital signs, and when to call the vet.', 'health', 'beginner', 'published', now(), 30),
('a1e40000-0000-4000-8000-000000000004', 'trailer-loading-and-hauling-safety', 'Trailer loading and hauling safety',
 'Checking the trailer, teaching a calm load, tying and doors, driving with horses, and long hauls.', 'safety', 'beginner', 'published', now(), 40),
('a1e40000-0000-4000-8000-000000000005', 'feeding-basics', 'Feeding basics',
 'Forage first, water and salt, grain, changing feed safely, and reading body condition.', 'care', 'beginner', 'published', now(), 50),
('a1e40000-0000-4000-8000-000000000006', 'show-day-prep', 'Show day prep',
 'The week before, what to pack, checking in, warm-up ring manners, and taking care of your horse after your class.', 'showing', 'beginner', 'published', now(), 60)
on conflict do nothing;

insert into horsegpt.learn_lessons (id, course_id, position, slug, title, minutes, body) values
-- Barrel racing basics
('a1e40000-0000-4000-8200-000000000011', 'a1e40000-0000-4000-8000-000000000001', 1, 'the-cloverleaf-pattern', 'The cloverleaf pattern', 4, $b$Barrel racing is run on a pattern of three barrels set in a triangle. You ride around each barrel once, then run straight home. From above, your path looks like a three-leaf clover, which is why it is called the cloverleaf pattern.

You can start at either the right or the left barrel:

- **Right barrel first:** turn right around the first barrel, then cross over and turn left around the second, then turn left around the third barrel at the far end.
- **Left barrel first:** the mirror image. Turn left at the first barrel, then right at the second and right at the third.

After the third barrel you run straight down the middle of the arena and back across the timer line. The clock starts and stops when you cross that line, usually by breaking an electric-eye beam.

Two rules to know from the start. Going off pattern (for example, circling a barrel the wrong way) usually means no time. Knocking a barrel over usually adds a penalty, often five seconds. Each association writes its own rules, so read the rulebook for the races you enter.$b$),
('a1e40000-0000-4000-8200-000000000012', 'a1e40000-0000-4000-8000-000000000001', 2, 'your-position-in-the-saddle', 'Your position in the saddle', 4, $b$A balanced rider makes it easier for the horse to run and turn.

- **Sit deep and centered.** Keep your weight in the middle of the saddle, with your heels down and your legs under you, not pushed forward.
- **Look where you are going.** Your eyes lead your body. Look at the spot past the barrel where you want to finish the turn, not at the barrel itself.
- **Hold the horn in the turn.** Many riders hold the saddle horn with the outside hand during the turn so they stay square and don't pull the horse off balance.
- **Use your inside hand low and wide.** Guide the horse's nose around the turn without pulling it into the barrel.
- **Stay quiet up the alley and between barrels.** Let the horse run in a straight line; don't sway or kick every stride.

Ride the pattern slowly at first and check yourself: are you sitting square when you start each turn? Ask a trainer or a friend to video a slow run so you can see your position from the side.$b$),
('a1e40000-0000-4000-8200-000000000013', 'a1e40000-0000-4000-8000-000000000001', 3, 'rating-and-the-pocket', 'Rating and the pocket', 5, $b$Two words come up in every barrel lesson: **rate** and **pocket**.

**Rate** is when the horse gathers itself and shortens its stride before the turn. A horse that rates well slows down just enough to turn tight without stopping. A horse that doesn't rate runs past the barrel and has to come back for it, which costs time.

The **pocket** is the space you leave between your horse and the barrel as you start the turn. You aim for a spot a little to the side of the barrel, so the horse has room to bend around it. Too little room and you are more likely to knock the barrel. Too much and the turn is wide and slow.

How riders help a horse rate:

- Sit down in the saddle as you get close to the barrel.
- Say a quiet word, such as "whoa" or "easy", the same way every time.
- Pick up the inside rein just before the turn, then release when the horse is bending around.

Practice the pocket at a walk and trot first. Speed comes later, once the horse knows the shape of the turn.$b$),
('a1e40000-0000-4000-8200-000000000014', 'a1e40000-0000-4000-8000-000000000001', 4, 'slow-work-builds-fast-runs', 'Slow work builds fast runs', 4, $b$Most barrel training happens slowly. Running the pattern at full speed every ride makes many horses nervous and sloppy, and it is hard on their legs.

Good slow work includes:

- **Walking and trotting the pattern** so the horse learns each turn and stays soft in your hands.
- **Circles and bending** away from the barrels to keep the horse supple on both sides.
- **Stops and backing up** so the horse listens when you sit down.
- **Long trotting outside** to build fitness and wind without pounding on the pattern.

A common plan is to make most rides slow and save full runs for competitions and the odd tune-up. Every horse is different, so work with a trainer on how often your horse should run.

Keep notes about each ride: what you worked on, how the horse felt, and any problems. Over a few weeks the notes show you what helps your horse most.$b$),
('a1e40000-0000-4000-8200-000000000015', 'a1e40000-0000-4000-8000-000000000001', 5, 'caring-for-a-barrel-horse', 'Caring for a barrel horse', 4, $b$Barrel horses sprint, turn hard and haul a lot. A few habits help keep them sound and happy.

- **Warm up and cool down.** Walk and trot for several minutes before you lope or run, and walk until the horse's breathing is back to normal afterward.
- **Check legs every day.** Feel for heat, swelling or cuts, especially after a run. Know what your horse's legs feel like on a normal day.
- **Protect the legs.** Many riders use splint boots and bell boots when running. Make sure boots fit and are clean.
- **Keep up with the farrier.** Turning on hard ground is tough on feet. Ask your farrier how often your horse needs trimming or shoes.
- **Watch the ground.** Deep, hard or uneven arena ground raises the risk of injury.
- **Give days off.** Rest days and turnout help the body and mind.

If your horse suddenly runs worse, refuses a turn or seems sore, it may be pain, not attitude. Ask your vet to check before you push harder.$b$),

-- Reading a pedigree
('a1e40000-0000-4000-8200-000000000021', 'a1e40000-0000-4000-8000-000000000002', 1, 'what-a-pedigree-shows', 'What a pedigree shows', 4, $b$A pedigree is a horse's family tree. It shows the horse's parents, grandparents and older ancestors, usually going back three to five generations.

Most pedigrees are drawn sideways:

- The horse itself is on the left.
- The **sire** (father) is on the top branch.
- The **dam** (mother) is on the bottom branch.
- Each branch then splits again into that horse's own sire and dam.

So the top half of a pedigree is the sire's family, and the bottom half is the dam's family.

People read pedigrees to learn what a horse was bred to do. A horse whose family has many good cutting horses was likely bred for cutting. A horse with many racing ancestors was probably bred for speed.

In HorseGPT, open any horse and look at its pedigree. Tap a name to jump to that ancestor's own record.$b$),
('a1e40000-0000-4000-8200-000000000022', 'a1e40000-0000-4000-8000-000000000002', 2, 'sire-dam-and-damsire', 'Sire, dam and damsire', 4, $b$Three names on a pedigree get the most attention.

- **Sire:** the father. A stallion may have hundreds of foals, so there is often a lot of information about what his foals have done.
- **Dam:** the mother. A mare usually has far fewer foals, so each one says a lot about her.
- **Damsire** (also called the **broodmare sire**): the father of the dam. People pay attention to the damsire because some stallions are known for siring daughters who become very good mothers.

When someone says a horse is "by" a stallion, they mean the stallion is its sire. When they say a horse is "out of" a mare, they mean the mare is its dam. So "by Sample Stallion, out of Sample Mare" names both parents.

The **produce record** is the list of a mare's foals and what they did. A mare with several winning foals is often called a good producer.$b$),
('a1e40000-0000-4000-8200-000000000023', 'a1e40000-0000-4000-8000-000000000002', 3, 'names-numbers-and-registries', 'Names, numbers and registries', 4, $b$Breed registries keep the official records for their breed. In the US that includes groups such as the American Quarter Horse Association, the American Paint Horse Association and The Jockey Club for Thoroughbreds.

When a foal is registered, it gets:

- A **registered name**, often a mix of its parents' names. Registered names are usually limited in length and must be unique in that registry.
- A **registration number**.
- Recorded **color, markings, sex and foaling date**.

Around the barn a horse usually has a shorter **barn name**. "Rio" might be registered as something much longer.

Many registries count every horse's age from January 1, whatever its real birthday. So a foal born in May becomes a yearling the next January 1.

Always check names carefully. Two horses can have very similar names, and spelling matters when you look up records.$b$),
('a1e40000-0000-4000-8200-000000000024', 'a1e40000-0000-4000-8000-000000000002', 4, 'looking-for-patterns', 'Looking for patterns', 5, $b$Once you can read a pedigree, look for names that show up more than once.

**Linebreeding** means the same ancestor appears more than once in a horse's pedigree, usually a few generations back. Breeders do this to try to keep traits of a famous horse. When the same horse appears very close up (for example, as a grandparent on both sides), people call it **inbreeding**, which carries more risk of passing on problems.

Some useful questions:

- Which stallions appear on both the sire's side and the dam's side?
- Are there famous performers in the first two or three generations?
- Did the dam's other foals do well?

Some breeds also have known genetic conditions. For example, there are DNA tests for several conditions in stock horse breeds. If you are buying or breeding, ask the seller for test results and talk to your vet.$b$),
('a1e40000-0000-4000-8200-000000000025', 'a1e40000-0000-4000-8000-000000000002', 5, 'what-a-pedigree-cant-tell-you', 'What a pedigree can''t tell you', 3, $b$A pedigree tells you what a horse was bred for. It does not tell you what the horse is like.

Things a pedigree can't show:

- Whether the horse is sound and healthy today.
- How it was trained and handled.
- Its temperament and whether it suits your riding.
- How it moves and whether its build suits your sport.

A horse with famous parents can be ordinary, and a horse with a plain pedigree can be a champion. Use the pedigree as one piece of the picture, together with the horse's own record, a vet check, and riding the horse yourself.

When HorseGPT shows facts about a horse, such as earnings or results, it shows where each fact came from. Tap the source to check it.$b$),

-- Daily health check
('a1e40000-0000-4000-8200-000000000031', 'a1e40000-0000-4000-8000-000000000003', 1, 'why-a-daily-check-matters', 'Why a daily check matters', 3, $b$Horses can't tell you when something is wrong, and some problems get worse quickly. A short check every day helps you notice changes early.

The most important thing is knowing what is **normal for your horse**. Every horse is a little different: how much it usually eats, how it stands, how its legs feel. Once you know normal, anything different stands out.

A good daily check takes about five minutes:

1. Look at the horse from a distance first. Is it standing and acting like usual?
2. Check feed, water and manure.
3. Look at the eyes, nose and coat.
4. Run your hands down each leg and pick out the feet.

Do the check at the same time every day, such as at feeding. Write down anything unusual with the date. You can keep these notes on your horse's record in HorseGPT and share them with your vet.$b$),
('a1e40000-0000-4000-8200-000000000032', 'a1e40000-0000-4000-8000-000000000003', 2, 'eating-drinking-and-manure', 'Eating, drinking and manure', 4, $b$What goes in and what comes out tells you a lot.

**Eating.** Did the horse finish its feed and hay like usual? A horse that leaves food it normally eats may be sick or in pain.

**Drinking.** Check that water is clean and that the level has gone down. An adult horse often drinks around 5 to 10 gallons a day, and more in hot weather or hard work. Learn how much your own horse usually drinks.

**Manure.** Look at the amount, shape and wetness. Healthy manure usually forms balls that break apart. Watch for:

- Much less manure than usual, or none.
- Very dry, hard balls.
- Watery diarrhea.

Less manure, together with not eating, pawing, rolling or looking at the belly, can be signs of colic. Colic can be serious. Call your vet right away if you see these signs.$b$),
('a1e40000-0000-4000-8200-000000000033', 'a1e40000-0000-4000-8000-000000000003', 3, 'eyes-nose-and-attitude', 'Eyes, nose and attitude', 3, $b$Next, look at the head and how the horse is acting.

- **Eyes:** should be clear and open. Watch for squinting, swelling, cloudiness or a lot of tearing. Eye problems can get worse fast, so call your vet if you see these.
- **Nose:** a small amount of clear discharge can be normal. Thick yellow or green discharge, a cough, or swelling under the jaw can mean infection.
- **Coat and skin:** look for cuts, bumps, bite marks, or patches of hair loss.
- **Attitude:** is the horse bright and interested, or dull and standing apart? A change in attitude is often the first sign that something is wrong.

If a horse has a fever, cough or nose discharge, keep it away from other horses until your vet says it is safe. Some infections spread easily between horses.$b$),
('a1e40000-0000-4000-8200-000000000034', 'a1e40000-0000-4000-8000-000000000003', 4, 'legs-and-feet', 'Legs and feet', 4, $b$Run your hand down each leg from the knee or hock to the hoof. Compare the left and right legs.

Feel for:

- **Heat** that wasn't there yesterday.
- **Swelling or puffiness**, especially around tendons and joints.
- **Cuts or scrapes**, which are easy to miss under mud.

Then pick up each foot and clean it out with a hoof pick, working from heel to toe. Look for:

- Stones or nails stuck in the sole.
- A bad smell or black, crumbly tissue in the grooves of the frog, which can be thrush.
- Loose or shifted shoes and cracks in the hoof wall.

You can also feel the **digital pulse** at the back of the fetlock. On a normal day it is faint. A strong, pounding pulse can mean pain in the foot, such as an abscess or laminitis. Ask your vet or farrier to show you where to feel it.

If the horse is lame (moving unevenly or limping), don't ride it. Call your vet.$b$),
('a1e40000-0000-4000-8200-000000000035', 'a1e40000-0000-4000-8000-000000000003', 5, 'vital-signs-learn-your-horses-normal', 'Vital signs: learn your horse''s normal', 5, $b$Vital signs are temperature, pulse and breathing rate. People often call them TPR. Learn your horse's normal numbers when it is calm and healthy, so you have something to compare with.

Rough ranges often given for a resting adult horse:

- **Temperature:** about 99 to 101 °F (37.2 to 38.3 °C), taken with a thermometer in the rectum.
- **Pulse:** about 28 to 44 beats a minute. Feel it under the jaw or listen with a stethoscope behind the left elbow.
- **Breathing:** about 10 to 24 breaths a minute. Watch the flank go in and out; one in-and-out is one breath.

Foals, very old horses, and horses that just worked or are hot or excited can be different. Your vet can tell you what is normal for your horse.

Write the numbers down with the date. If your horse seems sick, take its vital signs before you call the vet. The numbers help your vet decide how urgent it is.$b$),
('a1e40000-0000-4000-8200-000000000036', 'a1e40000-0000-4000-8000-000000000003', 6, 'when-to-call-the-vet', 'When to call the vet', 3, $b$When in doubt, call. Vets would rather hear from you early than too late.

Call your vet right away for:

- Signs of colic: pawing, rolling, looking at the belly, sweating, not eating, little or no manure.
- Sudden lameness or not wanting to put weight on a leg.
- A deep cut, a cut near a joint, or bleeding that won't stop.
- Eye injuries or a swollen, squinting eye.
- Trouble breathing, or food and saliva coming out of the nose (possible choke).
- A high temperature, or a horse that is very dull or won't get up.

While you wait, keep the horse somewhere safe and quiet, write down what you saw and when, and take vital signs if you can do it safely. Don't give any medicine unless your vet tells you to.

Save your vet's phone number in your phone and on the barn wall. HorseGPT can store your vet and farrier on your horse's record.$b$),

-- Trailer loading and hauling safety
('a1e40000-0000-4000-8200-000000000041', 'a1e40000-0000-4000-8000-000000000004', 1, 'before-you-load-trailer-check', 'Before you load: trailer check', 4, $b$Check the trailer and truck before every trip, even a short one.

- **Hitch:** the trailer is latched onto the ball or gooseneck and locked. Safety chains are attached (crossed under the tongue on a bumper-pull trailer).
- **Breakaway brake:** the cable is connected to the truck and the battery is charged.
- **Lights:** brake lights, turn signals and running lights all work.
- **Tires:** both truck and trailer tires have the right pressure and good tread. Carry a spare and a jack that fit the trailer.
- **Floor:** check under the mats now and then for soft or rotten boards or rust.
- **Inside:** no wasp nests, loose bolts or sharp edges. Hay net tied high enough that a horse can't get a leg in it.

Pack a kit with water, a bucket, a first-aid kit, a flashlight, extra halter and lead rope, and your horse's papers such as a current Coggins test and health certificate if you cross state lines.$b$),
('a1e40000-0000-4000-8200-000000000042', 'a1e40000-0000-4000-8000-000000000004', 2, 'teaching-a-calm-load', 'Teaching a calm load', 5, $b$Loading goes best when you teach it at home, with lots of time, before you ever need to go somewhere.

- **Groundwork first.** The horse should lead forward, stop and back up when asked, and move away from light pressure.
- **Make the trailer easy.** Park it on level ground, open it up so it is bright inside, and make sure it won't move.
- **Small steps.** Reward the horse for each try: sniffing the floor, one foot in, two feet in. Release pressure and let it rest when it tries.
- **Stay safe.** Never stand directly behind the horse, and never wrap the lead rope around your hand. Wear gloves and boots.
- **End on a good note.** Stop the session after a good try, even if the horse isn't all the way in yet.

Horses that load in a panic often had a bad trip before. If your horse is scared or dangerous to load, get help from an experienced trainer.$b$),
('a1e40000-0000-4000-8200-000000000043', 'a1e40000-0000-4000-8000-000000000004', 3, 'tying-dividers-and-doors', 'Tying, dividers and doors', 4, $b$The order you do things in the trailer matters.

**Loading (straight-load trailer):**

1. Lead the horse in.
2. Close the butt bar or rear door behind the horse first.
3. Then tie the head.

**Unloading:**

1. Untie the head first.
2. Then open the butt bar or door.

If a horse is tied and the back is open, it may pull back, find nothing behind it, panic and get hurt. Doing it in this order prevents that.

Tie with a quick-release knot or a breakaway tie, at about the height of the horse's withers, long enough that it can balance but not turn around or get its head under the divider.

In slant-load trailers, close the divider before tying, and untie before opening the divider. Always know where you will step if the horse moves suddenly.$b$),
('a1e40000-0000-4000-8200-000000000044', 'a1e40000-0000-4000-8000-000000000004', 4, 'on-the-road', 'On the road', 4, $b$Horses balance the whole trip, so drive as if you have a full glass of water on the dash.

- **Start and stop slowly.** Brake early and gently.
- **Take turns wide and slow.** The trailer cuts the corner more than the truck.
- **Leave extra space** to the vehicle in front. A loaded trailer needs much more distance to stop.
- **Watch the weather.** Horses get hot fast in a closed trailer. Open vents for airflow, but don't let horses hang their heads out of windows at speed.
- **Check on the horses** at every stop. Look for sweating, a shifted blanket, or a horse that is down or stuck.

Know your truck's towing limits and don't go over them. Your truck's manual lists the towing and hitch weights.

If you are a young rider, the adult driving is in charge. Remind them about the trailer check and make sure someone has the horse's papers.$b$),
('a1e40000-0000-4000-8200-000000000045', 'a1e40000-0000-4000-8000-000000000004', 5, 'long-hauls-and-arriving', 'Long hauls and arriving', 4, $b$Long trips are tiring for horses. Plan them like you would plan your own.

- **Stop every few hours** to check on the horses and offer water. Many horses drink less on the road, so offer water often.
- **Keep hay in front of them** to keep the gut moving, unless your vet says otherwise.
- **Don't unload on the side of the road** except in an emergency. A loose horse near traffic is very dangerous.
- **Plan overnight stops** at barns or fairgrounds that take travelling horses.

When you arrive:

- Let the horse walk and stretch.
- Check its legs and temperature. A fever after a long haul can be a sign of shipping fever, a lung infection. Call a vet if your horse has a fever, cough or is dull after a trip.
- Keep it away from strange horses' water buckets to lower the risk of picking up an infection.

HorseGPT can keep your haul plans and stops on the calendar so the whole team knows where you are.$b$),

-- Feeding basics
('a1e40000-0000-4000-8200-000000000051', 'a1e40000-0000-4000-8000-000000000005', 1, 'forage-first', 'Forage first', 4, $b$Horses are built to eat plants slowly for most of the day. Their stomach is small and their gut works best when food keeps moving through.

**Forage** means hay and pasture. It should be most of what a horse eats. A common rule of thumb is that horses eat roughly 1.5 to 2.5 percent of their body weight in feed each day, and most of that should be forage. Ask your vet or an equine nutritionist what is right for your horse.

Tips:

- Feed hay at least two or three times a day, or use a slow feeder so the horse can eat for longer.
- Look at your hay. Good hay smells sweet and has no mold, dust or weeds. Don't feed moldy hay.
- Weigh hay with a hanging scale once or twice so you know what a flake really weighs. Flakes vary a lot.
- Introduce lush spring pasture slowly. Too much rich grass too fast can cause colic or laminitis in some horses.$b$),
('a1e40000-0000-4000-8200-000000000052', 'a1e40000-0000-4000-8000-000000000005', 2, 'water-and-salt', 'Water and salt', 3, $b$Water is the most important nutrient. A horse needs clean, fresh water all the time.

- Clean buckets and troughs often. Algae, dead bugs and old feed make water less appealing.
- In winter, keep water from freezing. Horses often drink less when water is very cold, which raises the risk of impaction colic.
- In summer, and after hard work, horses can drink much more than usual.

**Salt** helps horses want to drink and replaces what they lose in sweat. Most horses should have a plain salt block or loose salt available. Horses that sweat a lot in hot weather or hard work may need more; ask your vet before adding electrolytes.

A simple check for drinking: note the water level at the same time each day. A sudden drop in how much your horse drinks is worth paying attention to.$b$),
('a1e40000-0000-4000-8200-000000000053', 'a1e40000-0000-4000-8000-000000000005', 3, 'grain-and-concentrates', 'Grain and concentrates', 4, $b$**Concentrates** are feeds like grain, pellets and textured feeds. They pack more energy into a small amount. Many horses that are in light work and on good hay don't need much, if any.

When a horse does get concentrates:

- **Feed by weight, not by scoop.** A scoop of one feed can weigh very different from a scoop of another. Weigh it once.
- **Split it into small meals.** Large grain meals can upset the gut.
- **Follow the label.** Commercial feeds list how much to feed for the horse's weight and work. Too little may not give the vitamins and minerals the feed is designed to supply.
- **Store feed safely.** Keep grain in a closed bin a horse can't get into. A horse that breaks in and eats a lot of grain is an emergency; call your vet right away.

A **ration balancer** is a small-serving feed that adds vitamins, minerals and protein without many calories. It can suit easy keepers. Ask your vet or nutritionist.$b$),
('a1e40000-0000-4000-8200-000000000054', 'a1e40000-0000-4000-8000-000000000005', 4, 'making-feed-changes', 'Making feed changes', 3, $b$The bacteria in a horse's gut need time to adjust to a new feed. Sudden changes can cause colic or diarrhea.

- **Change slowly**, usually over 7 to 10 days or longer. Mix a little of the new feed or hay with the old, and increase the new each day.
- **New hay counts too.** A new load of hay, even of the same type, can be different. Mix old and new for several days.
- **Keep a routine.** Horses do best with meals at about the same times each day.
- **Change one thing at a time** so you can tell what caused a change in your horse.

Write down each change with the date in your horse's feed plan. If your horse goes off its feed or has loose manure after a change, go back to the old feed and talk to your vet.$b$),
('a1e40000-0000-4000-8200-000000000055', 'a1e40000-0000-4000-8000-000000000005', 5, 'reading-body-condition', 'Reading body condition', 4, $b$**Body condition score** is a way to rate how much fat a horse carries. A widely used scale runs from 1 (very thin) to 9 (very fat). A score of about 5 is moderate: you can feel the ribs easily but not see them, and the back is flat.

Places to look and feel:

- **Ribs:** can you feel them with light pressure? Can you see them?
- **Behind the shoulder:** is there a fat pad?
- **Along the neck and crest:** is it hard and thick?
- **Tailhead and back:** is there a crease down the back, or bones sticking up?

Check every few weeks and write the score down. Winter coats can hide weight loss, so use your hands, not just your eyes. A weight tape is useful for tracking changes over time.

A horse that loses or gains weight without a reason should see the vet. Teeth, worms, pain and other health problems can all change weight.$b$),

-- Show day prep
('a1e40000-0000-4000-8200-000000000061', 'a1e40000-0000-4000-8000-000000000006', 1, 'the-week-before', 'The week before', 4, $b$Good shows start before you load the trailer.

- **Read the show bill or premium book.** Check the class list, times, entry deadlines and rules about dress and tack.
- **Enter on time** and keep the confirmation.
- **Paperwork:** make sure your horse has a current negative Coggins test and, if you cross state lines, a health certificate. Some shows need proof of vaccines. Bring your association membership cards.
- **Ride like normal.** Don't try to teach a big new skill the week of a show. Keep your horse fit and relaxed.
- **Bathe and clip** a day or two before, not the morning of, so the coat settles.
- **Plan the day:** what time you need to leave, where you'll park, and who is helping.

Put the show and every deadline on your HorseGPT calendar so the whole team gets reminders.$b$),
('a1e40000-0000-4000-8200-000000000062', 'a1e40000-0000-4000-8000-000000000006', 2, 'packing-list', 'Packing list', 3, $b$Pack the night before and check it off as you load.

**For the horse:** halter and lead rope (and a spare), saddle and pad, bridle, boots, hay, feed already weighed out, water buckets and water from home if your horse is picky, grooming kit, fly spray, a cooler or blanket for the weather, and a basic first-aid kit.

**For you:** show clothes, boots, helmet (and use it), gloves, number holder or pins, rain gear, sunscreen, snacks and water.

**Paperwork:** Coggins test, health certificate if needed, membership cards, entry confirmations, and your vet's phone number.

**Tools:** pitchfork and muck bucket if you have a stall, a hammer, zip ties, duct tape and a flashlight.

Keep a printed or saved copy of this list and add anything you forgot last time.$b$),
('a1e40000-0000-4000-8200-000000000063', 'a1e40000-0000-4000-8000-000000000006', 3, 'arriving-and-checking-in', 'Arriving and checking in', 3, $b$Get there early enough that nobody has to rush.

- **Park with room** to open the trailer and tie safely, away from traffic.
- **Unload calmly** and let your horse look around. Walk it around the grounds so it sees the new sights before you ride.
- **Check in at the show office:** confirm your entries, get your number, and ask about any schedule changes.
- **Find the important places:** warm-up arena, show arena, the in-gate, the bathroom and water.
- **Watch the order of go** or the posted schedule so you know when to start getting ready.

If anything is confusing, ask the show office. They answer the same questions all day and are usually glad to help.$b$),
('a1e40000-0000-4000-8200-000000000064', 'a1e40000-0000-4000-8000-000000000006', 4, 'warm-up-ring-manners', 'Warm-up ring manners', 4, $b$Warm-up arenas can be busy. A few shared rules keep everyone safe.

- **Pass left shoulder to left shoulder** when riding toward someone, unless the arena posts a different rule.
- **Slower horses stay toward the rail**, faster ones toward the inside, or as the arena posts.
- **Call out** when you need room, such as "rail" or "inside", and look before you turn or stop.
- **Leave a horse length** between you and the horse in front. A horse with a red ribbon in its tail may kick.
- **Don't stop in the middle of a path** to chat. Pull into the center or out of the way.
- **Follow the show staff.** Their instructions come first.

Be kind. Everyone in the warm-up is nervous about their own ride, including the riders who look calm.$b$),
('a1e40000-0000-4000-8200-000000000065', 'a1e40000-0000-4000-8000-000000000006', 5, 'after-your-class', 'After your class', 3, $b$However your run or class went, your horse comes first.

- **Cool down:** walk until breathing is normal. In hot weather, sponge or hose with water and keep walking.
- **Offer water and hay.**
- **Check legs and feet** for heat, swelling or cuts.
- **Untack and look** for rubs from the saddle or boots.

Then take care of the records:

- **Write down how it went:** what worked, what to practise, and your time or score.
- **Check results** when they are posted, and report any mistake to the show office quickly.
- **Add the result to HorseGPT** so it shows on your horse's record with the source.

Thank the show staff and volunteers. Shows run because people give their time.$b$)
on conflict do nothing;

insert into horsegpt.learn_quizzes (id, course_id, kind, title, summary) values
('a1e40000-0000-4000-8100-000000000001', 'a1e40000-0000-4000-8000-000000000001', 'course', 'Quiz: Barrel racing basics', 'Five questions about the pattern, rating and caring for a barrel horse.'),
('a1e40000-0000-4000-8100-000000000002', 'a1e40000-0000-4000-8000-000000000002', 'course', 'Quiz: Reading a pedigree', 'Five questions about sires, dams and what papers tell you.'),
('a1e40000-0000-4000-8100-000000000003', 'a1e40000-0000-4000-8000-000000000003', 'course', 'Quiz: Daily health check', 'Five questions about checking your horse every day.'),
('a1e40000-0000-4000-8100-000000000004', 'a1e40000-0000-4000-8000-000000000004', 'course', 'Quiz: Trailer loading and hauling safety', 'Five questions about safe loading and hauling.'),
('a1e40000-0000-4000-8100-000000000005', 'a1e40000-0000-4000-8000-000000000005', 'course', 'Quiz: Feeding basics', 'Five questions about forage, water and feed changes.'),
('a1e40000-0000-4000-8100-000000000006', 'a1e40000-0000-4000-8000-000000000006', 'course', 'Quiz: Show day prep', 'Five questions about getting ready for a show.')
on conflict do nothing;
insert into horsegpt.learn_quizzes (id, course_id, kind, title, summary) values
('a1e40000-0000-4000-8100-000000000007', null, 'glossary', 'Horse words quiz', 'Eight questions about common horse words from the glossary.')
on conflict do nothing;

insert into horsegpt.learn_quiz_questions (quiz_id, position, prompt, choices, answer, explanation) values
('a1e40000-0000-4000-8100-000000000001', 1, $q$How many barrels are in the standard barrel racing pattern?$q$, array['Two', 'Three', 'Four', 'Five'], 1, $q$The cloverleaf pattern uses three barrels set in a triangle.$q$),
('a1e40000-0000-4000-8100-000000000001', 2, $q$If you go to the right barrel first, which way do you turn at the second and third barrels?$q$, array['Right, then right', 'Left, then right', 'Left, then left', 'Right, then left'], 2, $q$Right barrel first means a right turn, then left at the second and left at the third.$q$),
('a1e40000-0000-4000-8100-000000000001', 3, $q$What does it mean when a horse "rates" before a barrel?$q$, array['It speeds up', 'It gathers itself and shortens its stride to turn', 'It stops and backs up', 'It changes leads in a straight line'], 1, $q$Rating means the horse gathers and shortens its stride just enough to turn.$q$),
('a1e40000-0000-4000-8100-000000000001', 4, $q$What is the "pocket"?$q$, array['A saddle bag', 'The space left between the horse and the barrel at the start of the turn', 'The gate into the arena', 'The penalty for a knocked barrel'], 1, $q$The pocket is the room you leave so the horse can bend around the barrel.$q$),
('a1e40000-0000-4000-8100-000000000001', 5, $q$Your barrel horse suddenly starts refusing turns. What is a good first step?$q$, array['Run it harder', 'Ask your vet to check for pain', 'Switch to a bigger bit', 'Stop feeding hay'], 1, $q$A change in performance can be pain. Have your vet check before you push harder.$q$),

('a1e40000-0000-4000-8100-000000000002', 1, $q$On a pedigree drawn sideways, where is the sire usually shown?$q$, array['On the top branch', 'On the bottom branch', 'In the middle', 'It is not shown'], 0, $q$The sire's family is the top half; the dam's family is the bottom half.$q$),
('a1e40000-0000-4000-8100-000000000002', 2, $q$What is a damsire?$q$, array['The dam''s mother', 'The father of the dam', 'A stallion''s first foal', 'A mare that has had many foals'], 1, $q$The damsire (broodmare sire) is the father of the horse's dam.$q$),
('a1e40000-0000-4000-8100-000000000002', 3, $q$"By Sample Stallion, out of Sample Mare" means...$q$, array['Sample Mare is the sire', 'Sample Stallion is the sire and Sample Mare is the dam', 'Both are grandparents', 'The horse was sold by Sample Stallion''s owner'], 1, $q$"By" names the sire; "out of" names the dam.$q$),
('a1e40000-0000-4000-8100-000000000002', 4, $q$What does linebreeding mean?$q$, array['Breeding only gray horses', 'The same ancestor appears more than once in the pedigree', 'Registering a horse twice', 'Breeding two horses of different breeds'], 1, $q$Linebreeding repeats an ancestor, usually a few generations back.$q$),
('a1e40000-0000-4000-8100-000000000002', 5, $q$Which of these can a pedigree NOT tell you?$q$, array['Who the sire is', 'Who the damsire is', 'Whether the horse is sound today', 'Which ancestors appear twice'], 2, $q$A pedigree shows family, not the horse's health, training or soundness today.$q$),

('a1e40000-0000-4000-8100-000000000003', 1, $q$What is the most useful thing to learn for daily health checks?$q$, array['What is normal for your horse', 'The horse''s registration number', 'The price of feed', 'The show schedule'], 0, $q$Knowing your horse's normal makes changes easy to spot.$q$),
('a1e40000-0000-4000-8100-000000000003', 2, $q$Which group of signs can point to colic?$q$, array['Shiny coat and good appetite', 'Pawing, rolling, looking at the belly, and little manure', 'Clear eyes and normal manure', 'Eating faster than usual'], 1, $q$These are common colic signs. Call your vet right away.$q$),
('a1e40000-0000-4000-8100-000000000003', 3, $q$What does TPR stand for?$q$, array['Trot, pace, run', 'Temperature, pulse and respiration', 'Tack, pad and reins', 'Time per run'], 1, $q$TPR means the three basic vital signs: temperature, pulse and breathing (respiration).$q$),
('a1e40000-0000-4000-8100-000000000003', 4, $q$A strong, pounding digital pulse at the back of the fetlock can mean...$q$, array['The horse is happy', 'Pain in the foot, such as an abscess or laminitis', 'The horse needs more grain', 'Nothing at all'], 1, $q$A bounding digital pulse can be a sign of foot pain. Call your vet.$q$),
('a1e40000-0000-4000-8100-000000000003', 5, $q$Your horse has a fever and a runny nose. What should you do?$q$, array['Ride it to warm it up', 'Keep it away from other horses and call your vet', 'Give it any medicine you have', 'Wait a week and see'], 1, $q$Separate a sick horse to protect others, and call your vet. Don't give medicine unless your vet says to.$q$),

('a1e40000-0000-4000-8100-000000000004', 1, $q$In a straight-load trailer, what do you do first after the horse walks in?$q$, array['Tie the head', 'Close the butt bar or rear door', 'Start driving', 'Take off the halter'], 1, $q$Close the back first, then tie. That way a horse can't pull back out of an open trailer while tied.$q$),
('a1e40000-0000-4000-8100-000000000004', 2, $q$When unloading, what do you do first?$q$, array['Open the rear door', 'Untie the head', 'Lower the ramp', 'Remove the hay net'], 1, $q$Untie first, then open the back.$q$),
('a1e40000-0000-4000-8100-000000000004', 3, $q$What is the breakaway brake for?$q$, array['It stops the trailer if it comes loose from the truck', 'It makes the horn louder', 'It opens the doors', 'It locks the tack room'], 0, $q$If the trailer separates, the cable pulls and the breakaway brake stops the trailer.$q$),
('a1e40000-0000-4000-8100-000000000004', 4, $q$Which is the safest way to drive with horses?$q$, array['Brake hard at the last moment', 'Take corners fast to save time', 'Start, stop and turn slowly and leave extra space', 'Let horses hang their heads out of the windows'], 2, $q$Horses balance the whole trip. Smooth driving keeps them safe.$q$),
('a1e40000-0000-4000-8100-000000000004', 5, $q$Your horse has a fever after a long haul. What could it be?$q$, array['Normal after any trip; ignore it', 'Possibly shipping fever, so call a vet', 'A sign it needs more grain', 'A sign the trailer is too big'], 1, $q$A fever after hauling can be shipping fever, a lung infection. Call a vet.$q$),

('a1e40000-0000-4000-8100-000000000005', 1, $q$What should make up most of a horse's diet?$q$, array['Grain', 'Treats', 'Forage such as hay and pasture', 'Supplements'], 2, $q$Horses are built to eat forage for much of the day.$q$),
('a1e40000-0000-4000-8100-000000000005', 2, $q$How long should a feed change usually take?$q$, array['One meal', 'One day', 'About 7 to 10 days or longer', 'It doesn''t matter'], 2, $q$Change slowly so the gut can adjust.$q$),
('a1e40000-0000-4000-8100-000000000005', 3, $q$Why should you weigh feed instead of measuring by scoop?$q$, array['Scoops of different feeds can weigh very different amounts', 'Scales are required by law', 'Horses prefer weighed feed', 'Scoops are unsafe'], 0, $q$Feeding by weight is more accurate.$q$),
('a1e40000-0000-4000-8100-000000000005', 4, $q$On the common 1 to 9 body condition scale, about what score is moderate?$q$, array['1', '3', '5', '9'], 2, $q$Around 5 is moderate: ribs easy to feel but not seen.$q$),
('a1e40000-0000-4000-8100-000000000005', 5, $q$A horse broke into the feed room and ate a lot of grain. What do you do?$q$, array['Nothing, it will be fine', 'Call your vet right away', 'Give it extra grain tomorrow', 'Ride it hard to burn it off'], 1, $q$Eating a lot of grain at once is an emergency. Call your vet.$q$),

('a1e40000-0000-4000-8100-000000000006', 1, $q$Which paper do many shows and states ask for to show a horse tested negative for equine infectious anemia?$q$, array['A Coggins test', 'A bill of sale', 'A feed tag', 'A farrier receipt'], 0, $q$A Coggins test checks for equine infectious anemia (EIA).$q$),
('a1e40000-0000-4000-8100-000000000006', 2, $q$When is a good time to bathe and clip before a show?$q$, array['The morning of the show', 'A day or two before', 'A month before', 'Never'], 1, $q$A day or two before lets the coat settle.$q$),
('a1e40000-0000-4000-8100-000000000006', 3, $q$In a busy warm-up arena, riders coming toward each other usually pass...$q$, array['Right shoulder to right shoulder', 'Left shoulder to left shoulder', 'Nose to nose', 'However they like'], 1, $q$Left to left is the usual rule unless the arena posts a different one.$q$),
('a1e40000-0000-4000-8100-000000000006', 4, $q$What does a red ribbon in a horse's tail often warn?$q$, array['The horse is for sale', 'The horse may kick', 'The horse won its class', 'The horse is young'], 1, $q$A red ribbon in the tail is a common warning that the horse may kick. Give it room.$q$),
('a1e40000-0000-4000-8100-000000000006', 5, $q$What comes first after your class?$q$, array['Checking social media', 'Cooling down your horse and offering water', 'Loading the trailer right away', 'Entering another class'], 1, $q$Your horse comes first: cool down, water and a leg check.$q$),

('a1e40000-0000-4000-8100-000000000007', 1, $q$What is a horse's dam?$q$, array['Its father', 'Its mother', 'Its trainer', 'Its stall'], 1, $q$The dam is the mother; the sire is the father.$q$),
('a1e40000-0000-4000-8100-000000000007', 2, $q$How tall is one "hand"?$q$, array['2 inches', '4 inches', '6 inches', '12 inches'], 1, $q$One hand is four inches, measured at the withers.$q$),
('a1e40000-0000-4000-8100-000000000007', 3, $q$Which color is a brown body with a black mane, tail and lower legs?$q$, array['Chestnut', 'Palomino', 'Bay', 'Gray'], 2, $q$Bay horses have a brown body with black points.$q$),
('a1e40000-0000-4000-8100-000000000007', 4, $q$What is a gelding?$q$, array['A young female horse', 'A castrated male horse', 'A horse under one year', 'A breeding stallion'], 1, $q$A gelding is a castrated male horse.$q$),
('a1e40000-0000-4000-8100-000000000007', 5, $q$In reining, what is a spin?$q$, array['A fast circle around the arena', 'A turn in place around a nearly still hind foot', 'A jump over a pole', 'A sliding stop'], 1, $q$In a spin the horse turns around its inside hind (pivot) foot.$q$),
('a1e40000-0000-4000-8100-000000000007', 6, $q$What is the "near side" of a horse?$q$, array['Its left side', 'Its right side', 'Its front', 'Its back'], 0, $q$The near side is the horse's left; the off side is its right.$q$),
('a1e40000-0000-4000-8100-000000000007', 7, $q$What is a furlong?$q$, array['A type of saddle', 'An eighth of a mile', 'A young horse', 'A jumping fault'], 1, $q$A furlong is an eighth of a mile, about 201 meters.$q$),
('a1e40000-0000-4000-8100-000000000007', 8, $q$What is the frog?$q$, array['A V-shaped pad on the bottom of the hoof', 'A kind of bit', 'A dressage movement', 'A rodeo event'], 0, $q$The frog is the V-shaped, rubbery part of the sole.$q$)
on conflict do nothing;

-- Starter patterns: our own written steps, with links to the official organizations (never their text).
insert into horsegpt.learn_patterns (id, title, discipline, organization, official_url, steps, notes, status, published_at) values
('a1e40000-0000-4000-8300-000000000001', 'Cloverleaf barrel pattern (right barrel first)', 'barrel', 'NBHA', 'https://www.nbha.com/',
 array[
  'Walk in and line up straight for the first barrel, the one on your right.',
  'Cross the timer line and ride toward a spot a little to the left of the right barrel, leaving room for the pocket.',
  'Sit down and ask your horse to rate as you reach the barrel.',
  'Turn right around the first barrel in one smooth circle.',
  'Look across to the second barrel and ride straight to it.',
  'Turn left around the second barrel.',
  'Look up the arena and ride to the third barrel at the far end.',
  'Turn left around the third barrel.',
  'Ride straight home down the middle and back across the timer line.'],
 'The left-first pattern is the mirror image: left, then right, then right. Barrel placement and rules are set by each association; check its rulebook.',
 'published', now()),
('a1e40000-0000-4000-8300-000000000002', 'Figure-eight warm-up', 'other', null, null,
 array[
  'Pick two cones or markers about 20 to 30 strides apart.',
  'Walk a circle to the left around the first marker.',
  'Straighten for a few strides as you cross the middle.',
  'Change bend and walk a circle to the right around the second marker.',
  'Repeat at the walk until both circles are round and the same size.',
  'Move up to a trot and keep the same shape.',
  'At the lope, ask for a simple or flying lead change in the middle, only if your horse already knows how.',
  'Finish with a walk on a loose rein.'],
 'A HorseGPT warm-up exercise to help your horse bend both ways. Not an official pattern.',
 'published', now())
on conflict do nothing;

