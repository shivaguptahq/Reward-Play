// 40 verified questions: General Knowledge (20) & Science (20)
// Format: [id, category, difficulty, text, [correctOption, wrong1, wrong2, wrong3], 0, explanation]
// Options are shuffled per session before serving to the client.

export const QUIZ_DATA_PART_1 = [
  // === GENERAL KNOWLEDGE (20: 7 easy, 7 medium, 6 hard) ===
  ['gk01', 'General Knowledge', 'easy', 'How many days are in a leap year?', ['366', '365', '364', '367'], 0, 'A leap year adds February 29, making 366 days.'],
  ['gk02', 'General Knowledge', 'easy', 'Which is the largest ocean?', ['Pacific', 'Atlantic', 'Indian', 'Arctic'], 0, 'The Pacific Ocean is the largest ocean on Earth.'],
  ['gk03', 'General Knowledge', 'easy', 'How many colours are in a rainbow?', ['7', '6', '8', '5'], 0, 'A classic rainbow has 7 colours.'],
  ['gk04', 'General Knowledge', 'easy', 'Which animal is called the ship of the desert?', ['Camel', 'Horse', 'Donkey', 'Elephant'], 0, 'The camel is called the ship of the desert.'],
  ['gk05', 'General Knowledge', 'easy', 'How many continents are there?', ['7', '5', '6', '8'], 0, 'There are 7 continents on Earth.'],
  ['gk06', 'General Knowledge', 'easy', 'Which is the largest mammal?', ['Blue whale', 'Elephant', 'Giraffe', 'Hippo'], 0, 'The blue whale is the largest known mammal.'],
  ['gk07', 'General Knowledge', 'easy', 'How many sides does a hexagon have?', ['6', '5', '7', '8'], 0, 'A hexagon is a polygon with 6 sides.'],
  ['gk08', 'General Knowledge', 'medium', 'What is the capital of Japan?', ['Tokyo', 'Kyoto', 'Osaka', 'Seoul'], 0, 'Tokyo is the capital city of Japan.'],
  ['gk09', 'General Knowledge', 'medium', 'Which is the smallest country by area?', ['Vatican City', 'Monaco', 'Nauru', 'Malta'], 0, 'Vatican City is the smallest sovereign state by area.'],
  ['gk10', 'General Knowledge', 'medium', 'What is the currency of the United Kingdom?', ['Pound sterling', 'Euro', 'Dollar', 'Franc'], 0, 'The United Kingdom uses the Pound sterling.'],
  ['gk11', 'General Knowledge', 'medium', 'Who painted the Mona Lisa?', ['Leonardo da Vinci', 'Michelangelo', 'Raphael', 'Picasso'], 0, 'Leonardo da Vinci painted the Mona Lisa.'],
  ['gk12', 'General Knowledge', 'medium', 'Which is the largest hot desert?', ['Sahara', 'Thar', 'Gobi', 'Kalahari'], 0, 'The Sahara is the largest hot desert in the world.'],
  ['gk13', 'General Knowledge', 'medium', 'What is the capital of Canada?', ['Ottawa', 'Toronto', 'Vancouver', 'Montreal'], 0, 'Ottawa is the federal capital of Canada.'],
  ['gk14', 'General Knowledge', 'medium', 'Who wrote Romeo and Juliet?', ['Shakespeare', 'Dickens', 'Tolstoy', 'Mark Twain'], 0, 'William Shakespeare wrote Romeo and Juliet.'],
  ['gk15', 'General Knowledge', 'hard', 'What is the capital of Australia?', ['Canberra', 'Sydney', 'Melbourne', 'Perth'], 0, 'Canberra is the capital city of Australia.'],
  ['gk16', 'General Knowledge', 'hard', 'In which year did World War II end?', ['1945', '1939', '1944', '1950'], 0, 'World War II ended in 1945.'],
  ['gk17', 'General Knowledge', 'hard', 'Which country gifted the Statue of Liberty to the US?', ['France', 'Britain', 'Spain', 'Italy'], 0, 'France gifted the Statue of Liberty to the United States.'],
  ['gk18', 'General Knowledge', 'hard', 'Which is the deepest ocean trench?', ['Mariana', 'Tonga', 'Java', 'Puerto Rico'], 0, 'The Mariana Trench is the deepest known ocean trench.'],
  ['gk19', 'General Knowledge', 'hard', 'How many keys does a standard piano have?', ['88', '76', '66', '92'], 0, 'A standard piano has 88 keys.'],
  ['gk20', 'General Knowledge', 'hard', 'Which is the largest island (not a continent)?', ['Greenland', 'Borneo', 'Madagascar', 'New Guinea'], 0, 'Greenland is the largest island that is not a continent.'],

  // === SCIENCE (20: 7 easy, 7 medium, 6 hard) ===
  ['sc01', 'Science', 'easy', 'Which gas do humans need to breathe?', ['Oxygen', 'Nitrogen', 'Helium', 'Hydrogen'], 0, 'Humans need oxygen for cellular respiration.'],
  ['sc02', 'Science', 'easy', 'What is the chemical formula of water?', ['H2O', 'CO2', 'O2', 'NaCl'], 0, 'Water is composed of hydrogen and oxygen as H2O.'],
  ['sc03', 'Science', 'easy', 'Which planet is called the Red Planet?', ['Mars', 'Venus', 'Jupiter', 'Saturn'], 0, 'Mars appears reddish due to iron oxide on its surface.'],
  ['sc04', 'Science', 'easy', 'Which organ pumps blood?', ['Heart', 'Liver', 'Lung', 'Kidney'], 0, 'The heart pumps blood throughout the body.'],
  ['sc05', 'Science', 'easy', "What is Earth's natural satellite?", ['Moon', 'Sun', 'Mars', 'Venus'], 0, 'The Moon is Earth’s only natural satellite.'],
  ['sc06', 'Science', 'easy', 'At sea level, water boils at?', ['100 C', '90 C', '80 C', '120 C'], 0, 'At standard sea-level pressure, water boils at 100 C.'],
  ['sc07', 'Science', 'easy', 'Which part of a plant makes most of its food?', ['Leaf', 'Root', 'Flower', 'Seed'], 0, 'Leaves perform most photosynthesis to make plant food.'],
  ['sc08', 'Science', 'medium', 'Which is the largest planet?', ['Jupiter', 'Saturn', 'Neptune', 'Earth'], 0, 'Jupiter is the largest planet in our solar system.'],
  ['sc09', 'Science', 'medium', 'Which gas do plants absorb in photosynthesis?', ['Carbon dioxide', 'Oxygen', 'Nitrogen', 'Hydrogen'], 0, 'Plants absorb carbon dioxide during photosynthesis.'],
  ['sc10', 'Science', 'medium', 'What is the chemical symbol of gold?', ['Au', 'Ag', 'Gd', 'Go'], 0, 'Gold has the chemical symbol Au (from Latin aurum).'],
  ['sc11', 'Science', 'medium', 'How many bones are in an adult human body?', ['206', '201', '212', '300'], 0, 'An adult human skeleton has 206 bones.'],
  ['sc12', 'Science', 'medium', 'What is the SI unit of force?', ['Newton', 'Joule', 'Watt', 'Pascal'], 0, 'Force is measured in Newtons in the SI system.'],
  ['sc13', 'Science', 'medium', 'Which is the largest human organ?', ['Skin', 'Liver', 'Brain', 'Lung'], 0, 'Skin is the body’s largest external organ.'],
  ['sc14', 'Science', 'medium', 'Which vitamin does sunlight help the body make?', ['Vitamin D', 'Vitamin A', 'Vitamin C', 'Vitamin K'], 0, 'Sunlight exposure stimulates Vitamin D production.'],
  ['sc15', 'Science', 'hard', 'What is the powerhouse of the cell?', ['Mitochondria', 'Nucleus', 'Ribosome', 'Golgi body'], 0, 'Mitochondria generate most cellular ATP energy.'],
  ['sc16', 'Science', 'hard', 'What is the atomic number of carbon?', ['6', '8', '12', '14'], 0, 'Carbon has 6 protons, giving it atomic number 6.'],
  ['sc17', 'Science', 'hard', "Which is the most abundant gas in Earth's air?", ['Nitrogen', 'Oxygen', 'Argon', 'Carbon dioxide'], 0, 'Earth’s air is about 78% nitrogen.'],
  ['sc18', 'Science', 'hard', 'Which is the hardest natural substance?', ['Diamond', 'Iron', 'Quartz', 'Granite'], 0, 'Diamond ranks 10 on the Mohs hardness scale.'],
  ['sc19', 'Science', 'hard', 'Which metal is liquid at room temperature?', ['Mercury', 'Lead', 'Tin', 'Zinc'], 0, 'Mercury stays liquid at room temperature.'],
  ['sc20', 'Science', 'hard', 'Which blood group is the universal red cell donor?', ['O negative', 'AB positive', 'A positive', 'B negative'], 0, 'O negative red cells lack A, B, and Rh antigens.'],
];
