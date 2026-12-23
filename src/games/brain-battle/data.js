// Client-safe Quiz bank: ONLY question IDs, text, and options (30 per category = 150 total).
// Correct answers, indices, and explanations NEVER leave the server.

export const QUIZ_DATA_VERSION = 1;
export const QUIZ_STORAGE_DATA_KEY = 'quiz:data';
export const QUIZ_STORAGE_VERSION_KEY = 'quiz:version';

export const QUIZ_CATEGORIES = [
  'General Knowledge',
  'Science',
  'Sports',
  'India',
  'Technology',
];

export const QUIZ_DATA = [
  {
    "id": "general_knowledge",
    "name": "General Knowledge",
    "questions": [
      {
        "id": "gk01",
        "text": "How many days are in a leap year?",
        "options": [
          "365",
          "366",
          "367",
          "364"
        ]
      },
      {
        "id": "gk02",
        "text": "Which is the largest ocean?",
        "options": [
          "Indian",
          "Arctic",
          "Pacific",
          "Atlantic"
        ]
      },
      {
        "id": "gk03",
        "text": "How many colours are in a rainbow?",
        "options": [
          "8",
          "5",
          "6",
          "7"
        ]
      },
      {
        "id": "gk04",
        "text": "Which animal is called the ship of the desert?",
        "options": [
          "Camel",
          "Donkey",
          "Horse",
          "Elephant"
        ]
      },
      {
        "id": "gk05",
        "text": "How many continents are there?",
        "options": [
          "5",
          "7",
          "8",
          "6"
        ]
      },
      {
        "id": "gk06",
        "text": "Which is the largest mammal?",
        "options": [
          "Giraffe",
          "Hippo",
          "Blue whale",
          "Elephant"
        ]
      },
      {
        "id": "gk07",
        "text": "How many sides does a hexagon have?",
        "options": [
          "7",
          "8",
          "5",
          "6"
        ]
      },
      {
        "id": "gk21",
        "text": "Which planet is closest to the Sun?",
        "options": [
          "Venus",
          "Mars",
          "Earth",
          "Mercury"
        ]
      },
      {
        "id": "gk22",
        "text": "How many months have 31 days?",
        "options": [
          "5",
          "6",
          "7",
          "8"
        ]
      },
      {
        "id": "gk23",
        "text": "Which direction does the Sun rise from?",
        "options": [
          "West",
          "South",
          "East",
          "North"
        ]
      },
      {
        "id": "gk08",
        "text": "What is the capital of Japan?",
        "options": [
          "Tokyo",
          "Osaka",
          "Kyoto",
          "Seoul"
        ]
      },
      {
        "id": "gk09",
        "text": "Which is the smallest country by area?",
        "options": [
          "Monaco",
          "Vatican City",
          "Malta",
          "Nauru"
        ]
      },
      {
        "id": "gk10",
        "text": "What is the currency of the United Kingdom?",
        "options": [
          "Euro",
          "Dollar",
          "Franc",
          "Pound sterling"
        ]
      },
      {
        "id": "gk11",
        "text": "Who painted the Mona Lisa?",
        "options": [
          "Leonardo da Vinci",
          "Picasso",
          "Raphael",
          "Michelangelo"
        ]
      },
      {
        "id": "gk12",
        "text": "Which is the largest hot desert?",
        "options": [
          "Kalahari",
          "Sahara",
          "Thar",
          "Gobi"
        ]
      },
      {
        "id": "gk13",
        "text": "What is the capital of Canada?",
        "options": [
          "Vancouver",
          "Toronto",
          "Ottawa",
          "Montreal"
        ]
      },
      {
        "id": "gk14",
        "text": "Who wrote Romeo and Juliet?",
        "options": [
          "Dickens",
          "Tolstoy",
          "Mark Twain",
          "Shakespeare"
        ]
      },
      {
        "id": "gk24",
        "text": "Which is the longest river in South America?",
        "options": [
          "Amazon",
          "Parana",
          "Sao Francisco",
          "Orinoco"
        ]
      },
      {
        "id": "gk25",
        "text": "In which country are the ancient pyramids of Giza located?",
        "options": [
          "Mexico",
          "Sudan",
          "Peru",
          "Egypt"
        ]
      },
      {
        "id": "gk26",
        "text": "How many sides does an octagon have?",
        "options": [
          "7",
          "6",
          "8",
          "10"
        ]
      },
      {
        "id": "gk27",
        "text": "Which mountain range separates Europe from Asia?",
        "options": [
          "Rockies",
          "Ural Mountains",
          "Alps",
          "Andes"
        ]
      },
      {
        "id": "gk15",
        "text": "What is the capital of Australia?",
        "options": [
          "Canberra",
          "Perth",
          "Melbourne",
          "Sydney"
        ]
      },
      {
        "id": "gk16",
        "text": "In which year did World War II end?",
        "options": [
          "1950",
          "1945",
          "1939",
          "1944"
        ]
      },
      {
        "id": "gk17",
        "text": "Which country gifted the Statue of Liberty to the US?",
        "options": [
          "Spain",
          "Britain",
          "France",
          "Italy"
        ]
      },
      {
        "id": "gk18",
        "text": "Which is the deepest ocean trench?",
        "options": [
          "Tonga",
          "Puerto Rico",
          "Java",
          "Mariana"
        ]
      },
      {
        "id": "gk19",
        "text": "How many keys does a standard piano have?",
        "options": [
          "88",
          "92",
          "66",
          "76"
        ]
      },
      {
        "id": "gk20",
        "text": "Which is the largest island (not a continent)?",
        "options": [
          "Greenland",
          "Madagascar",
          "New Guinea",
          "Borneo"
        ]
      },
      {
        "id": "gk28",
        "text": "What is the capital city of Brazil?",
        "options": [
          "Brasilia",
          "Sao Paulo",
          "Salvador",
          "Rio de Janeiro"
        ]
      },
      {
        "id": "gk29",
        "text": "Who was the first woman to win a Nobel Prize?",
        "options": [
          "Rosalind Franklin",
          "Jane Addams",
          "Ada Lovelace",
          "Marie Curie"
        ]
      },
      {
        "id": "gk30",
        "text": "Which strait separates Asia from North America?",
        "options": [
          "Strait of Malacca",
          "Bering Strait",
          "Strait of Gibraltar",
          "Palk Strait"
        ]
      }
    ]
  },
  {
    "id": "science",
    "name": "Science",
    "questions": [
      {
        "id": "sc01",
        "text": "Which gas do humans need to breathe?",
        "options": [
          "Nitrogen",
          "Hydrogen",
          "Oxygen",
          "Helium"
        ]
      },
      {
        "id": "sc02",
        "text": "What is the chemical formula of water?",
        "options": [
          "H2O",
          "O2",
          "NaCl",
          "CO2"
        ]
      },
      {
        "id": "sc03",
        "text": "Which planet is called the Red Planet?",
        "options": [
          "Venus",
          "Saturn",
          "Jupiter",
          "Mars"
        ]
      },
      {
        "id": "sc04",
        "text": "Which organ pumps blood?",
        "options": [
          "Lung",
          "Liver",
          "Heart",
          "Kidney"
        ]
      },
      {
        "id": "sc05",
        "text": "What is Earth's natural satellite?",
        "options": [
          "Sun",
          "Venus",
          "Moon",
          "Mars"
        ]
      },
      {
        "id": "sc06",
        "text": "At sea level, water boils at?",
        "options": [
          "100 C",
          "80 C",
          "120 C",
          "90 C"
        ]
      },
      {
        "id": "sc07",
        "text": "Which part of a plant makes most of its food?",
        "options": [
          "Root",
          "Seed",
          "Flower",
          "Leaf"
        ]
      },
      {
        "id": "sc21",
        "text": "What force pulls objects toward Earth?",
        "options": [
          "Magnetism",
          "Inertia",
          "Friction",
          "Gravity"
        ]
      },
      {
        "id": "sc22",
        "text": "How many teeth are in a full adult human set?",
        "options": [
          "32",
          "28",
          "30",
          "24"
        ]
      },
      {
        "id": "sc23",
        "text": "Which instrument measures temperature?",
        "options": [
          "Barometer",
          "Compass",
          "Thermometer",
          "Ammeter"
        ]
      },
      {
        "id": "sc08",
        "text": "Which is the largest planet?",
        "options": [
          "Jupiter",
          "Saturn",
          "Neptune",
          "Earth"
        ]
      },
      {
        "id": "sc09",
        "text": "Which gas do plants absorb in photosynthesis?",
        "options": [
          "Oxygen",
          "Hydrogen",
          "Carbon dioxide",
          "Nitrogen"
        ]
      },
      {
        "id": "sc10",
        "text": "What is the chemical symbol of gold?",
        "options": [
          "Gd",
          "Go",
          "Ag",
          "Au"
        ]
      },
      {
        "id": "sc11",
        "text": "How many bones are in an adult human body?",
        "options": [
          "212",
          "300",
          "206",
          "201"
        ]
      },
      {
        "id": "sc12",
        "text": "What is the SI unit of force?",
        "options": [
          "Joule",
          "Newton",
          "Pascal",
          "Watt"
        ]
      },
      {
        "id": "sc13",
        "text": "Which is the largest human organ?",
        "options": [
          "Skin",
          "Brain",
          "Liver",
          "Lung"
        ]
      },
      {
        "id": "sc14",
        "text": "Which vitamin does sunlight help the body make?",
        "options": [
          "Vitamin C",
          "Vitamin K",
          "Vitamin A",
          "Vitamin D"
        ]
      },
      {
        "id": "sc24",
        "text": "What is the chemical symbol for sodium?",
        "options": [
          "Sd",
          "S",
          "Na",
          "So"
        ]
      },
      {
        "id": "sc25",
        "text": "Which blood cells help fight infections?",
        "options": [
          "Platelets",
          "Plasma",
          "Red blood cells",
          "White blood cells"
        ]
      },
      {
        "id": "sc26",
        "text": "What is the approximate speed of light in vacuum?",
        "options": [
          "300,000 km/s",
          "150,000 km/s",
          "30,000 km/s",
          "1,000 km/s"
        ]
      },
      {
        "id": "sc27",
        "text": "Which part of the human eye controls how much light enters?",
        "options": [
          "Cornea",
          "Iris",
          "Optic nerve",
          "Retina"
        ]
      },
      {
        "id": "sc15",
        "text": "What is the powerhouse of the cell?",
        "options": [
          "Ribosome",
          "Golgi body",
          "Mitochondria",
          "Nucleus"
        ]
      },
      {
        "id": "sc16",
        "text": "What is the atomic number of carbon?",
        "options": [
          "8",
          "6",
          "14",
          "12"
        ]
      },
      {
        "id": "sc17",
        "text": "Which is the most abundant gas in Earth's air?",
        "options": [
          "Nitrogen",
          "Argon",
          "Oxygen",
          "Carbon dioxide"
        ]
      },
      {
        "id": "sc18",
        "text": "Which is the hardest natural substance?",
        "options": [
          "Iron",
          "Quartz",
          "Granite",
          "Diamond"
        ]
      },
      {
        "id": "sc19",
        "text": "Which metal is liquid at room temperature?",
        "options": [
          "Tin",
          "Zinc",
          "Mercury",
          "Lead"
        ]
      },
      {
        "id": "sc20",
        "text": "Which blood group is the universal red cell donor?",
        "options": [
          "A positive",
          "B negative",
          "O negative",
          "AB positive"
        ]
      },
      {
        "id": "sc28",
        "text": "What is the pH value of pure water at 25 C?",
        "options": [
          "5",
          "14",
          "7",
          "0"
        ]
      },
      {
        "id": "sc29",
        "text": "Which subatomic particle carries a negative charge?",
        "options": [
          "Neutron",
          "Positron",
          "Proton",
          "Electron"
        ]
      },
      {
        "id": "sc30",
        "text": "Which organelle converts sunlight into sugars in plant cells?",
        "options": [
          "Lysosome",
          "Chloroplast",
          "Centrosome",
          "Vacuole"
        ]
      }
    ]
  },
  {
    "id": "sports",
    "name": "Sports",
    "questions": [
      {
        "id": "sp01",
        "text": "Players per side on a cricket field?",
        "options": [
          "11",
          "10",
          "12",
          "9"
        ]
      },
      {
        "id": "sp02",
        "text": "Players per side in football?",
        "options": [
          "7",
          "10",
          "11",
          "9"
        ]
      },
      {
        "id": "sp03",
        "text": "Which sport uses a shuttlecock?",
        "options": [
          "Squash",
          "Tennis",
          "Badminton",
          "Hockey"
        ]
      },
      {
        "id": "sp04",
        "text": "Balls in a standard cricket over?",
        "options": [
          "4",
          "8",
          "5",
          "6"
        ]
      },
      {
        "id": "sp05",
        "text": "Which sport has checkmate?",
        "options": [
          "Chess",
          "Ludo",
          "Polo",
          "Carrom"
        ]
      },
      {
        "id": "sp06",
        "text": "Rings on the Olympic flag?",
        "options": [
          "4",
          "7",
          "5",
          "6"
        ]
      },
      {
        "id": "sp07",
        "text": "Which sport is played at Wimbledon?",
        "options": [
          "Cricket",
          "Golf",
          "Tennis",
          "Rugby"
        ]
      },
      {
        "id": "sp21",
        "text": "How many runs is a ball hit over the cricket boundary without bouncing?",
        "options": [
          "6",
          "4",
          "2",
          "8"
        ]
      },
      {
        "id": "sp22",
        "text": "Which sport uses a cue stick and coloured balls on a table?",
        "options": [
          "Baseball",
          "Squash",
          "Bowling",
          "Billiards"
        ]
      },
      {
        "id": "sp23",
        "text": "How many minutes is a regulation football match excluding added time?",
        "options": [
          "90",
          "80",
          "100",
          "60"
        ]
      },
      {
        "id": "sp08",
        "text": "Players per side on a basketball court?",
        "options": [
          "6",
          "4",
          "7",
          "5"
        ]
      },
      {
        "id": "sp09",
        "text": "How often are the Summer Olympics held?",
        "options": [
          "Every 4 years",
          "Every 3 years",
          "Every 5 years",
          "Every 2 years"
        ]
      },
      {
        "id": "sp10",
        "text": "Which sport is Neeraj Chopra known for?",
        "options": [
          "Javelin throw",
          "Shot put",
          "Discus",
          "Long jump"
        ]
      },
      {
        "id": "sp11",
        "text": "Players per side in volleyball?",
        "options": [
          "5",
          "8",
          "6",
          "7"
        ]
      },
      {
        "id": "sp12",
        "text": "Which country won the first FIFA World Cup?",
        "options": [
          "Uruguay",
          "Italy",
          "Argentina",
          "Brazil"
        ]
      },
      {
        "id": "sp13",
        "text": "Which sport is PV Sindhu known for?",
        "options": [
          "Tennis",
          "Wrestling",
          "Boxing",
          "Badminton"
        ]
      },
      {
        "id": "sp14",
        "text": "Which sport uses the term birdie?",
        "options": [
          "Golf",
          "Baseball",
          "Hockey",
          "Boxing"
        ]
      },
      {
        "id": "sp24",
        "text": "How many squares are on a standard chessboard?",
        "options": [
          "49",
          "100",
          "64",
          "81"
        ]
      },
      {
        "id": "sp25",
        "text": "Which country is considered the birthplace of cricket?",
        "options": [
          "England",
          "India",
          "Australia",
          "South Africa"
        ]
      },
      {
        "id": "sp26",
        "text": "How many points is a free throw worth in basketball?",
        "options": [
          "2",
          "4",
          "3",
          "1"
        ]
      },
      {
        "id": "sp27",
        "text": "Which trophy is awarded to the winner of the FIFA World Cup?",
        "options": [
          "FIFA World Cup Trophy",
          "Vince Lombardi Trophy",
          "Davis Cup",
          "Stanley Cup"
        ]
      },
      {
        "id": "sp15",
        "text": "In which year did India first win the Cricket World Cup?",
        "options": [
          "1975",
          "2011",
          "1983",
          "1987"
        ]
      },
      {
        "id": "sp16",
        "text": "Length of a cricket pitch?",
        "options": [
          "22 yards",
          "24 yards",
          "18 yards",
          "20 yards"
        ]
      },
      {
        "id": "sp17",
        "text": "Official marathon distance?",
        "options": [
          "40 km",
          "41.5 km",
          "45 km",
          "42.195 km"
        ]
      },
      {
        "id": "sp18",
        "text": "India's first individual Olympic gold winner?",
        "options": [
          "Leander Paes",
          "Neeraj Chopra",
          "Abhinav Bindra",
          "Milkha Singh"
        ]
      },
      {
        "id": "sp19",
        "text": "Maximum break in snooker without a foul bonus?",
        "options": [
          "155",
          "100",
          "147",
          "180"
        ]
      },
      {
        "id": "sp20",
        "text": "Which city hosted the first modern Olympics?",
        "options": [
          "Paris",
          "Rome",
          "Athens",
          "London"
        ]
      },
      {
        "id": "sp28",
        "text": "Who scored the first double century in Men ODI cricket?",
        "options": [
          "Virender Sehwag",
          "Chris Gayle",
          "Sachin Tendulkar",
          "Rohit Sharma"
        ]
      },
      {
        "id": "sp29",
        "text": "How many Grand Slam tournaments are held in tennis each year?",
        "options": [
          "4",
          "3",
          "5",
          "6"
        ]
      },
      {
        "id": "sp30",
        "text": "What is the regulation diameter of a basketball hoop?",
        "options": [
          "18 inches",
          "12 inches",
          "20 inches",
          "15 inches"
        ]
      }
    ]
  },
  {
    "id": "india",
    "name": "India",
    "questions": [
      {
        "id": "in01",
        "text": "What is the capital of India?",
        "options": [
          "New Delhi",
          "Chennai",
          "Kolkata",
          "Mumbai"
        ]
      },
      {
        "id": "in02",
        "text": "What is India's national bird?",
        "options": [
          "Eagle",
          "Peacock",
          "Parrot",
          "Sparrow"
        ]
      },
      {
        "id": "in03",
        "text": "What is India's national animal?",
        "options": [
          "Elephant",
          "Lion",
          "Tiger",
          "Leopard"
        ]
      },
      {
        "id": "in04",
        "text": "Colours in the Indian flag stripes and chakra?",
        "options": [
          "3",
          "5",
          "2",
          "4"
        ]
      },
      {
        "id": "in05",
        "text": "In which city is the Taj Mahal?",
        "options": [
          "Agra",
          "Jaipur",
          "Lucknow",
          "Delhi"
        ]
      },
      {
        "id": "in06",
        "text": "India's Independence Day is on?",
        "options": [
          "14 November",
          "15 August",
          "26 January",
          "2 October"
        ]
      },
      {
        "id": "in07",
        "text": "Which city is called the Pink City?",
        "options": [
          "Udaipur",
          "Jodhpur",
          "Jaipur",
          "Bhopal"
        ]
      },
      {
        "id": "in21",
        "text": "Which sacred river flows from the Himalayas to the Bay of Bengal?",
        "options": [
          "Ganga",
          "Godavari",
          "Yamuna",
          "Kaveri"
        ]
      },
      {
        "id": "in22",
        "text": "Which festival is known as the Festival of Lights in India?",
        "options": [
          "Pongal",
          "Baisakhi",
          "Holi",
          "Diwali"
        ]
      },
      {
        "id": "in23",
        "text": "What is the official currency of India?",
        "options": [
          "Nepalese Rupee",
          "Sri Lankan Rupee",
          "Indian Rupee",
          "Bangladeshi Taka"
        ]
      },
      {
        "id": "in08",
        "text": "Who was India's first Prime Minister?",
        "options": [
          "Sardar Patel",
          "B R Ambedkar",
          "Rajendra Prasad",
          "Jawaharlal Nehru"
        ]
      },
      {
        "id": "in09",
        "text": "Who was India's first President?",
        "options": [
          "Rajendra Prasad",
          "Jawaharlal Nehru",
          "Zakir Husain",
          "S Radhakrishnan"
        ]
      },
      {
        "id": "in10",
        "text": "Which is the largest Indian state by area?",
        "options": [
          "Madhya Pradesh",
          "Maharashtra",
          "Rajasthan",
          "Uttar Pradesh"
        ]
      },
      {
        "id": "in11",
        "text": "Who wrote the national anthem?",
        "options": [
          "Premchand",
          "Rabindranath Tagore",
          "Bankim Chandra",
          "Sarojini Naidu"
        ]
      },
      {
        "id": "in12",
        "text": "Spokes in the Ashoka Chakra?",
        "options": [
          "24",
          "22",
          "32",
          "20"
        ]
      },
      {
        "id": "in13",
        "text": "Which is the smallest Indian state by area?",
        "options": [
          "Sikkim",
          "Kerala",
          "Tripura",
          "Goa"
        ]
      },
      {
        "id": "in14",
        "text": "In which year did the Constitution take effect?",
        "options": [
          "1949",
          "1947",
          "1950",
          "1952"
        ]
      },
      {
        "id": "in24",
        "text": "Which city is known as the Silicon Valley of India?",
        "options": [
          "Hyderabad",
          "Bengaluru",
          "Chennai",
          "Pune"
        ]
      },
      {
        "id": "in25",
        "text": "What is the name of India's national space agency?",
        "options": [
          "ISRO",
          "BARC",
          "DRDO",
          "HAL"
        ]
      },
      {
        "id": "in26",
        "text": "In which state is the Konark Sun Temple located?",
        "options": [
          "Gujarat",
          "Maharashtra",
          "Karnataka",
          "Odisha"
        ]
      },
      {
        "id": "in27",
        "text": "Which Indian city stands on the banks of the Hooghly River?",
        "options": [
          "Varanasi",
          "Surat",
          "Kolkata",
          "Patna"
        ]
      },
      {
        "id": "in15",
        "text": "Who built the Red Fort in Delhi?",
        "options": [
          "Akbar",
          "Aurangzeb",
          "Shah Jahan",
          "Babur"
        ]
      },
      {
        "id": "in16",
        "text": "Which state has the longest mainland coastline?",
        "options": [
          "Gujarat",
          "Andhra Pradesh",
          "Maharashtra",
          "Tamil Nadu"
        ]
      },
      {
        "id": "in17",
        "text": "Who was the first Indian in space?",
        "options": [
          "Kalpana Chawla",
          "Sunita Williams",
          "Vikram Sarabhai",
          "Rakesh Sharma"
        ]
      },
      {
        "id": "in18",
        "text": "Where is Kaziranga National Park?",
        "options": [
          "Assam",
          "West Bengal",
          "Odisha",
          "Meghalaya"
        ]
      },
      {
        "id": "in19",
        "text": "Who founded the Maurya Empire?",
        "options": [
          "Ashoka",
          "Samudragupta",
          "Chandragupta Maurya",
          "Bindusara"
        ]
      },
      {
        "id": "in20",
        "text": "In which year was the Dandi March?",
        "options": [
          "1920",
          "1930",
          "1919",
          "1942"
        ]
      },
      {
        "id": "in28",
        "text": "Who chaired the Drafting Committee of India's Constitution?",
        "options": [
          "Rajendra Prasad",
          "B R Ambedkar",
          "K M Munshi",
          "Sardar Patel"
        ]
      },
      {
        "id": "in29",
        "text": "Which Indian mission landed near the lunar south pole in 2023?",
        "options": [
          "Chandrayaan-3",
          "Chandrayaan-1",
          "Mangalyaan",
          "Aditya-L1"
        ]
      },
      {
        "id": "in30",
        "text": "In which year was the Reserve Bank of India established?",
        "options": [
          "1935",
          "1921",
          "1950",
          "1947"
        ]
      }
    ]
  },
  {
    "id": "technology",
    "name": "Technology",
    "questions": [
      {
        "id": "tc01",
        "text": "What does CPU stand for?",
        "options": [
          "Central Processing Unit",
          "Computer Personal Unit",
          "Central Power Unit",
          "Core Program Utility"
        ]
      },
      {
        "id": "tc02",
        "text": "Which company makes the iPhone?",
        "options": [
          "Samsung",
          "Google",
          "Nokia",
          "Apple"
        ]
      },
      {
        "id": "tc03",
        "text": "Which device is used to type?",
        "options": [
          "Speaker",
          "Printer",
          "Keyboard",
          "Monitor"
        ]
      },
      {
        "id": "tc04",
        "text": "Which company developed Windows?",
        "options": [
          "Apple",
          "Microsoft",
          "Intel",
          "IBM"
        ]
      },
      {
        "id": "tc05",
        "text": "What does Wi-Fi mainly provide?",
        "options": [
          "Wireless networking",
          "Printing",
          "Charging",
          "Cooling"
        ]
      },
      {
        "id": "tc06",
        "text": "Which company owns YouTube?",
        "options": [
          "Meta",
          "Amazon",
          "Microsoft",
          "Google"
        ]
      },
      {
        "id": "tc07",
        "text": "Which of these is a web browser?",
        "options": [
          "Excel",
          "Oracle",
          "Firefox",
          "Linux"
        ]
      },
      {
        "id": "tc21",
        "text": "What does USB stand for?",
        "options": [
          "Universal Serial Bus",
          "Ultra Speed Byte",
          "User Storage Box",
          "Unified System Board"
        ]
      },
      {
        "id": "tc22",
        "text": "Which key is used with Ctrl to copy selected text?",
        "options": [
          "V",
          "Z",
          "C",
          "X"
        ]
      },
      {
        "id": "tc23",
        "text": "Which mobile operating system is developed by Google?",
        "options": [
          "Windows Mobile",
          "iOS",
          "Android",
          "Symbian"
        ]
      },
      {
        "id": "tc08",
        "text": "What does RAM stand for?",
        "options": [
          "Read Access Memory",
          "Random Access Memory",
          "Run All Memory",
          "Rapid Action Memory"
        ]
      },
      {
        "id": "tc09",
        "text": "What does URL stand for?",
        "options": [
          "Uniform Resource Locator",
          "User Routing Line",
          "Universal Read Link",
          "Unified Remote Login"
        ]
      },
      {
        "id": "tc10",
        "text": "How many bits are in a byte?",
        "options": [
          "16",
          "32",
          "8",
          "4"
        ]
      },
      {
        "id": "tc11",
        "text": "Which language mainly styles web pages?",
        "options": [
          "SQL",
          "C",
          "HTML",
          "CSS"
        ]
      },
      {
        "id": "tc12",
        "text": "Who is called the father of the computer?",
        "options": [
          "Charles Babbage",
          "Alan Turing",
          "Bill Gates",
          "Tim Berners-Lee"
        ]
      },
      {
        "id": "tc13",
        "text": "Which company owns WhatsApp?",
        "options": [
          "Google",
          "Meta",
          "Microsoft",
          "Apple"
        ]
      },
      {
        "id": "tc14",
        "text": "What does PDF stand for?",
        "options": [
          "Public Document Form",
          "Page Design Format",
          "Portable Document Format",
          "Printed Data File"
        ]
      },
      {
        "id": "tc24",
        "text": "What does HTTP stand for?",
        "options": [
          "High Transmission Text Path",
          "Hyperlink Transport Program",
          "Host Terminal Transfer Port",
          "Hypertext Transfer Protocol"
        ]
      },
      {
        "id": "tc25",
        "text": "Which storage type uses flash memory with no moving parts?",
        "options": [
          "SSD",
          "Floppy disk",
          "Magnetic tape",
          "HDD"
        ]
      },
      {
        "id": "tc26",
        "text": "What does GPU stand for?",
        "options": [
          "Graphical Port User",
          "Graphics Processing Unit",
          "General Program Utility",
          "Global Packet Unit"
        ]
      },
      {
        "id": "tc27",
        "text": "Which company develops TypeScript?",
        "options": [
          "Meta",
          "Google",
          "Microsoft",
          "Oracle"
        ]
      },
      {
        "id": "tc15",
        "text": "Who invented the World Wide Web?",
        "options": [
          "Steve Jobs",
          "Linus Torvalds",
          "Vint Cerf",
          "Tim Berners-Lee"
        ]
      },
      {
        "id": "tc16",
        "text": "What is binary 1010 in decimal?",
        "options": [
          "10",
          "8",
          "12",
          "5"
        ]
      },
      {
        "id": "tc17",
        "text": "Who created the Linux kernel?",
        "options": [
          "Dennis Ritchie",
          "Linus Torvalds",
          "Guido van Rossum",
          "Ken Thompson"
        ]
      },
      {
        "id": "tc18",
        "text": "Who created the C language?",
        "options": [
          "Bjarne Stroustrup",
          "Guido van Rossum",
          "Dennis Ritchie",
          "James Gosling"
        ]
      },
      {
        "id": "tc19",
        "text": "Default port for HTTPS?",
        "options": [
          "21",
          "25",
          "80",
          "443"
        ]
      },
      {
        "id": "tc20",
        "text": "Which data structure works as first in, first out?",
        "options": [
          "Stack",
          "Graph",
          "Tree",
          "Queue"
        ]
      },
      {
        "id": "tc28",
        "text": "Which protocol translates domain names into IP addresses?",
        "options": [
          "DHCP",
          "SMTP",
          "FTP",
          "DNS"
        ]
      },
      {
        "id": "tc29",
        "text": "What is the time complexity of binary search on a sorted array?",
        "options": [
          "O(log n)",
          "O(n log n)",
          "O(1)",
          "O(n)"
        ]
      },
      {
        "id": "tc30",
        "text": "In HTTP status codes, what does 404 mean?",
        "options": [
          "Not Found",
          "Forbidden",
          "Bad Gateway",
          "Unauthorized"
        ]
      }
    ]
  }
];

function isValidStoredQuizData(parsed) {
  if (!Array.isArray(parsed) || parsed.length !== QUIZ_DATA.length) return false;
  const expectedNames = new Set(QUIZ_CATEGORIES);
  for (const cat of parsed) {
    if (!cat || typeof cat.name !== 'string' || !expectedNames.has(cat.name)) return false;
    if (!Array.isArray(cat.questions) || cat.questions.length === 0) return false;
    for (const q of cat.questions) {
      if (
        !q ||
        typeof q.id !== 'string' ||
        typeof q.text !== 'string' ||
        !Array.isArray(q.options) ||
        q.options.length !== 4 ||
        q.options.some((o) => typeof o !== 'string' || o.length === 0) ||
        'correctId' in q ||
        'correctAnswer' in q ||
        'answer' in q ||
        'explanation' in q
      ) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Ensures 'quiz:data' and 'quiz:version' exist cleanly in localStorage.
 * Rewrites ONLY when missing, corrupted, or QUIZ_DATA_VERSION changes.
 * Always falls back safely to in-memory QUIZ_DATA if storage is blocked.
 */
export function ensureQuizDataInStorage() {
  try {
    if (typeof localStorage === 'undefined') {
      return QUIZ_DATA;
    }
    const savedVer = localStorage.getItem(QUIZ_STORAGE_VERSION_KEY);
    const savedRaw = localStorage.getItem(QUIZ_STORAGE_DATA_KEY);
    if (savedVer === String(QUIZ_DATA_VERSION) && savedRaw) {
      const parsed = JSON.parse(savedRaw);
      if (isValidStoredQuizData(parsed)) {
        return parsed;
      }
    }
    localStorage.setItem(QUIZ_STORAGE_DATA_KEY, JSON.stringify(QUIZ_DATA));
    localStorage.setItem(QUIZ_STORAGE_VERSION_KEY, String(QUIZ_DATA_VERSION));
    return QUIZ_DATA;
  } catch {
    return QUIZ_DATA;
  }
}

export function getCategoryQuestionsFromStorage(categoryName) {
  const bank = ensureQuizDataInStorage();
  const cat = bank.find((c) => c.name === categoryName) || bank[0];
  return Array.isArray(cat?.questions) ? cat.questions : [];
}

export function getQuizQuestionLookupMap() {
  const bank = ensureQuizDataInStorage();
  const map = new Map();
  for (const cat of bank) {
    for (const q of cat.questions || []) {
      map.set(q.id, { ...q, category: cat.name });
    }
  }
  return map;
}
