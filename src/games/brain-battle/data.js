// Client-safe Quiz bank: ONLY question IDs, text, and options (30 per category = 150 total).
// Correct answers, indices, and explanations NEVER leave the server.

export const QUIZ_DATA_VERSION = 2;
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
          "366",
          "364",
          "367",
          "365"
        ]
      },
      {
        "id": "gk02",
        "text": "Which is the largest ocean?",
        "options": [
          "Arctic",
          "Pacific",
          "Indian",
          "Atlantic"
        ]
      },
      {
        "id": "gk03",
        "text": "How many colours are in a rainbow?",
        "options": [
          "8",
          "5",
          "7",
          "6"
        ]
      },
      {
        "id": "gk04",
        "text": "Which animal is called the ship of the desert?",
        "options": [
          "Camel",
          "Horse",
          "Elephant",
          "Donkey"
        ]
      },
      {
        "id": "gk05",
        "text": "How many continents are there?",
        "options": [
          "8",
          "5",
          "7",
          "6"
        ]
      },
      {
        "id": "gk06",
        "text": "Which is the largest mammal?",
        "options": [
          "Blue whale",
          "Hippo",
          "Giraffe",
          "Elephant"
        ]
      },
      {
        "id": "gk07",
        "text": "How many sides does a hexagon have?",
        "options": [
          "8",
          "5",
          "6",
          "7"
        ]
      },
      {
        "id": "gk21",
        "text": "Which planet is closest to the Sun?",
        "options": [
          "Earth",
          "Mercury",
          "Mars",
          "Venus"
        ]
      },
      {
        "id": "gk22",
        "text": "How many months have 31 days?",
        "options": [
          "8",
          "7",
          "5",
          "6"
        ]
      },
      {
        "id": "gk23",
        "text": "Which direction does the Sun rise from?",
        "options": [
          "South",
          "West",
          "East",
          "North"
        ]
      },
      {
        "id": "gk08",
        "text": "What is the capital of Japan?",
        "options": [
          "Kyoto",
          "Osaka",
          "Tokyo",
          "Seoul"
        ]
      },
      {
        "id": "gk09",
        "text": "Which is the smallest country by area?",
        "options": [
          "Nauru",
          "Vatican City",
          "Monaco",
          "Malta"
        ]
      },
      {
        "id": "gk10",
        "text": "What is the currency of the United Kingdom?",
        "options": [
          "Pound sterling",
          "Dollar",
          "Franc",
          "Euro"
        ]
      },
      {
        "id": "gk11",
        "text": "Who painted the Mona Lisa?",
        "options": [
          "Picasso",
          "Leonardo da Vinci",
          "Raphael",
          "Michelangelo"
        ]
      },
      {
        "id": "gk12",
        "text": "Which is the largest hot desert?",
        "options": [
          "Sahara",
          "Kalahari",
          "Thar",
          "Gobi"
        ]
      },
      {
        "id": "gk13",
        "text": "What is the capital of Canada?",
        "options": [
          "Montreal",
          "Vancouver",
          "Toronto",
          "Ottawa"
        ]
      },
      {
        "id": "gk14",
        "text": "Who wrote Romeo and Juliet?",
        "options": [
          "Tolstoy",
          "Dickens",
          "Mark Twain",
          "Shakespeare"
        ]
      },
      {
        "id": "gk24",
        "text": "Which is the longest river in South America?",
        "options": [
          "Orinoco",
          "Sao Francisco",
          "Parana",
          "Amazon"
        ]
      },
      {
        "id": "gk25",
        "text": "In which country are the ancient pyramids of Giza located?",
        "options": [
          "Egypt",
          "Sudan",
          "Mexico",
          "Peru"
        ]
      },
      {
        "id": "gk26",
        "text": "How many sides does an octagon have?",
        "options": [
          "6",
          "8",
          "10",
          "7"
        ]
      },
      {
        "id": "gk27",
        "text": "Which mountain range separates Europe from Asia?",
        "options": [
          "Ural Mountains",
          "Rockies",
          "Alps",
          "Andes"
        ]
      },
      {
        "id": "gk15",
        "text": "What is the capital of Australia?",
        "options": [
          "Sydney",
          "Melbourne",
          "Canberra",
          "Perth"
        ]
      },
      {
        "id": "gk16",
        "text": "In which year did World War II end?",
        "options": [
          "1944",
          "1950",
          "1939",
          "1945"
        ]
      },
      {
        "id": "gk17",
        "text": "Which country gifted the Statue of Liberty to the US?",
        "options": [
          "Italy",
          "Spain",
          "Britain",
          "France"
        ]
      },
      {
        "id": "gk18",
        "text": "Which is the deepest ocean trench?",
        "options": [
          "Java",
          "Tonga",
          "Mariana",
          "Puerto Rico"
        ]
      },
      {
        "id": "gk19",
        "text": "How many keys does a standard piano have?",
        "options": [
          "76",
          "66",
          "92",
          "88"
        ]
      },
      {
        "id": "gk20",
        "text": "Which is the largest island (not a continent)?",
        "options": [
          "New Guinea",
          "Greenland",
          "Madagascar",
          "Borneo"
        ]
      },
      {
        "id": "gk28",
        "text": "What is the capital city of Brazil?",
        "options": [
          "Rio de Janeiro",
          "Brasilia",
          "Salvador",
          "Sao Paulo"
        ]
      },
      {
        "id": "gk29",
        "text": "Who was the first woman to win a Nobel Prize?",
        "options": [
          "Marie Curie",
          "Ada Lovelace",
          "Rosalind Franklin",
          "Jane Addams"
        ]
      },
      {
        "id": "gk30",
        "text": "Which strait separates Asia from North America?",
        "options": [
          "Palk Strait",
          "Strait of Malacca",
          "Strait of Gibraltar",
          "Bering Strait"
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
          "Helium",
          "Hydrogen",
          "Nitrogen",
          "Oxygen"
        ]
      },
      {
        "id": "sc02",
        "text": "What is the chemical formula of water?",
        "options": [
          "CO2",
          "H2O",
          "O2",
          "NaCl"
        ]
      },
      {
        "id": "sc03",
        "text": "Which planet is called the Red Planet?",
        "options": [
          "Jupiter",
          "Venus",
          "Mars",
          "Saturn"
        ]
      },
      {
        "id": "sc04",
        "text": "Which organ pumps blood?",
        "options": [
          "Heart",
          "Liver",
          "Lung",
          "Kidney"
        ]
      },
      {
        "id": "sc05",
        "text": "What is Earth's natural satellite?",
        "options": [
          "Mars",
          "Sun",
          "Moon",
          "Venus"
        ]
      },
      {
        "id": "sc06",
        "text": "At sea level, water boils at?",
        "options": [
          "100 C",
          "90 C",
          "120 C",
          "80 C"
        ]
      },
      {
        "id": "sc07",
        "text": "Which part of a plant makes most of its food?",
        "options": [
          "Flower",
          "Leaf",
          "Root",
          "Seed"
        ]
      },
      {
        "id": "sc21",
        "text": "What force pulls objects toward Earth?",
        "options": [
          "Gravity",
          "Magnetism",
          "Friction",
          "Inertia"
        ]
      },
      {
        "id": "sc22",
        "text": "How many teeth are in a full adult human set?",
        "options": [
          "28",
          "30",
          "32",
          "24"
        ]
      },
      {
        "id": "sc23",
        "text": "Which instrument measures temperature?",
        "options": [
          "Ammeter",
          "Compass",
          "Thermometer",
          "Barometer"
        ]
      },
      {
        "id": "sc08",
        "text": "Which is the largest planet?",
        "options": [
          "Saturn",
          "Jupiter",
          "Earth",
          "Neptune"
        ]
      },
      {
        "id": "sc09",
        "text": "Which gas do plants absorb in photosynthesis?",
        "options": [
          "Hydrogen",
          "Oxygen",
          "Nitrogen",
          "Carbon dioxide"
        ]
      },
      {
        "id": "sc10",
        "text": "What is the chemical symbol of gold?",
        "options": [
          "Au",
          "Gd",
          "Ag",
          "Go"
        ]
      },
      {
        "id": "sc11",
        "text": "How many bones are in an adult human body?",
        "options": [
          "201",
          "212",
          "300",
          "206"
        ]
      },
      {
        "id": "sc12",
        "text": "What is the SI unit of force?",
        "options": [
          "Watt",
          "Joule",
          "Newton",
          "Pascal"
        ]
      },
      {
        "id": "sc13",
        "text": "Which is the largest human organ?",
        "options": [
          "Liver",
          "Skin",
          "Brain",
          "Lung"
        ]
      },
      {
        "id": "sc14",
        "text": "Which vitamin does sunlight help the body make?",
        "options": [
          "Vitamin C",
          "Vitamin D",
          "Vitamin K",
          "Vitamin A"
        ]
      },
      {
        "id": "sc24",
        "text": "What is the chemical symbol for sodium?",
        "options": [
          "So",
          "S",
          "Sd",
          "Na"
        ]
      },
      {
        "id": "sc25",
        "text": "Which blood cells help fight infections?",
        "options": [
          "Plasma",
          "Red blood cells",
          "White blood cells",
          "Platelets"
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
          "Retina",
          "Cornea",
          "Iris",
          "Optic nerve"
        ]
      },
      {
        "id": "sc15",
        "text": "What is the powerhouse of the cell?",
        "options": [
          "Mitochondria",
          "Nucleus",
          "Ribosome",
          "Golgi body"
        ]
      },
      {
        "id": "sc16",
        "text": "What is the atomic number of carbon?",
        "options": [
          "12",
          "14",
          "8",
          "6"
        ]
      },
      {
        "id": "sc17",
        "text": "Which is the most abundant gas in Earth's air?",
        "options": [
          "Carbon dioxide",
          "Nitrogen",
          "Argon",
          "Oxygen"
        ]
      },
      {
        "id": "sc18",
        "text": "Which is the hardest natural substance?",
        "options": [
          "Quartz",
          "Granite",
          "Iron",
          "Diamond"
        ]
      },
      {
        "id": "sc19",
        "text": "Which metal is liquid at room temperature?",
        "options": [
          "Zinc",
          "Tin",
          "Lead",
          "Mercury"
        ]
      },
      {
        "id": "sc20",
        "text": "Which blood group is the universal red cell donor?",
        "options": [
          "O negative",
          "AB positive",
          "A positive",
          "B negative"
        ]
      },
      {
        "id": "sc28",
        "text": "What is the pH value of pure water at 25 C?",
        "options": [
          "0",
          "7",
          "14",
          "5"
        ]
      },
      {
        "id": "sc29",
        "text": "Which subatomic particle carries a negative charge?",
        "options": [
          "Positron",
          "Proton",
          "Electron",
          "Neutron"
        ]
      },
      {
        "id": "sc30",
        "text": "Which organelle converts sunlight into sugars in plant cells?",
        "options": [
          "Vacuole",
          "Chloroplast",
          "Lysosome",
          "Centrosome"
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
          "9",
          "10",
          "12"
        ]
      },
      {
        "id": "sp02",
        "text": "Players per side in football?",
        "options": [
          "9",
          "7",
          "11",
          "10"
        ]
      },
      {
        "id": "sp03",
        "text": "Which sport uses a shuttlecock?",
        "options": [
          "Tennis",
          "Squash",
          "Badminton",
          "Hockey"
        ]
      },
      {
        "id": "sp04",
        "text": "Balls in a standard cricket over?",
        "options": [
          "6",
          "8",
          "4",
          "5"
        ]
      },
      {
        "id": "sp05",
        "text": "Which sport has checkmate?",
        "options": [
          "Carrom",
          "Polo",
          "Ludo",
          "Chess"
        ]
      },
      {
        "id": "sp06",
        "text": "Rings on the Olympic flag?",
        "options": [
          "6",
          "4",
          "7",
          "5"
        ]
      },
      {
        "id": "sp07",
        "text": "Which sport is played at Wimbledon?",
        "options": [
          "Golf",
          "Tennis",
          "Rugby",
          "Cricket"
        ]
      },
      {
        "id": "sp21",
        "text": "How many runs is a ball hit over the cricket boundary without bouncing?",
        "options": [
          "4",
          "2",
          "6",
          "8"
        ]
      },
      {
        "id": "sp22",
        "text": "Which sport uses a cue stick and coloured balls on a table?",
        "options": [
          "Baseball",
          "Bowling",
          "Billiards",
          "Squash"
        ]
      },
      {
        "id": "sp23",
        "text": "How many minutes is a regulation football match excluding added time?",
        "options": [
          "60",
          "90",
          "80",
          "100"
        ]
      },
      {
        "id": "sp08",
        "text": "Players per side on a basketball court?",
        "options": [
          "5",
          "4",
          "6",
          "7"
        ]
      },
      {
        "id": "sp09",
        "text": "How often are the Summer Olympics held?",
        "options": [
          "Every 5 years",
          "Every 3 years",
          "Every 4 years",
          "Every 2 years"
        ]
      },
      {
        "id": "sp10",
        "text": "Which sport is Neeraj Chopra known for?",
        "options": [
          "Shot put",
          "Javelin throw",
          "Discus",
          "Long jump"
        ]
      },
      {
        "id": "sp11",
        "text": "Players per side in volleyball?",
        "options": [
          "7",
          "5",
          "6",
          "8"
        ]
      },
      {
        "id": "sp12",
        "text": "Which country won the first FIFA World Cup?",
        "options": [
          "Brazil",
          "Italy",
          "Uruguay",
          "Argentina"
        ]
      },
      {
        "id": "sp13",
        "text": "Which sport is PV Sindhu known for?",
        "options": [
          "Badminton",
          "Boxing",
          "Tennis",
          "Wrestling"
        ]
      },
      {
        "id": "sp14",
        "text": "Which sport uses the term birdie?",
        "options": [
          "Boxing",
          "Hockey",
          "Baseball",
          "Golf"
        ]
      },
      {
        "id": "sp24",
        "text": "How many squares are on a standard chessboard?",
        "options": [
          "81",
          "64",
          "100",
          "49"
        ]
      },
      {
        "id": "sp25",
        "text": "Which country is considered the birthplace of cricket?",
        "options": [
          "South Africa",
          "Australia",
          "India",
          "England"
        ]
      },
      {
        "id": "sp26",
        "text": "How many points is a free throw worth in basketball?",
        "options": [
          "3",
          "1",
          "4",
          "2"
        ]
      },
      {
        "id": "sp27",
        "text": "In which sport do players score a strike by knocking down ten pins?",
        "options": [
          "Squash",
          "Bowling",
          "Golf",
          "Curling"
        ]
      },
      {
        "id": "sp15",
        "text": "In which year did India first win the Cricket World Cup?",
        "options": [
          "1987",
          "2011",
          "1983",
          "1975"
        ]
      },
      {
        "id": "sp16",
        "text": "Length of a cricket pitch?",
        "options": [
          "22 yards",
          "18 yards",
          "24 yards",
          "20 yards"
        ]
      },
      {
        "id": "sp17",
        "text": "Official marathon distance?",
        "options": [
          "42.195 km",
          "45 km",
          "41.5 km",
          "40 km"
        ]
      },
      {
        "id": "sp18",
        "text": "India's first individual Olympic gold winner?",
        "options": [
          "Neeraj Chopra",
          "Abhinav Bindra",
          "Milkha Singh",
          "Leander Paes"
        ]
      },
      {
        "id": "sp19",
        "text": "Maximum break in snooker without a foul bonus?",
        "options": [
          "100",
          "155",
          "180",
          "147"
        ]
      },
      {
        "id": "sp20",
        "text": "Which city hosted the first modern Olympics?",
        "options": [
          "London",
          "Paris",
          "Rome",
          "Athens"
        ]
      },
      {
        "id": "sp28",
        "text": "Who scored the first double century in Men ODI cricket?",
        "options": [
          "Chris Gayle",
          "Virender Sehwag",
          "Rohit Sharma",
          "Sachin Tendulkar"
        ]
      },
      {
        "id": "sp29",
        "text": "How many Grand Slam tournaments are held in tennis each year?",
        "options": [
          "4",
          "3",
          "6",
          "5"
        ]
      },
      {
        "id": "sp30",
        "text": "What is the regulation diameter of a basketball hoop?",
        "options": [
          "15 inches",
          "20 inches",
          "12 inches",
          "18 inches"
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
          "Chennai",
          "Kolkata",
          "Mumbai",
          "New Delhi"
        ]
      },
      {
        "id": "in02",
        "text": "What is India's national bird?",
        "options": [
          "Sparrow",
          "Eagle",
          "Parrot",
          "Peacock"
        ]
      },
      {
        "id": "in03",
        "text": "What is India's national animal?",
        "options": [
          "Leopard",
          "Elephant",
          "Lion",
          "Tiger"
        ]
      },
      {
        "id": "in04",
        "text": "Colours in the Indian flag stripes and chakra?",
        "options": [
          "4",
          "2",
          "3",
          "5"
        ]
      },
      {
        "id": "in05",
        "text": "In which city is the Taj Mahal?",
        "options": [
          "Delhi",
          "Agra",
          "Jaipur",
          "Lucknow"
        ]
      },
      {
        "id": "in06",
        "text": "India's Independence Day is on?",
        "options": [
          "15 August",
          "2 October",
          "14 November",
          "26 January"
        ]
      },
      {
        "id": "in07",
        "text": "Which city is called the Pink City?",
        "options": [
          "Jodhpur",
          "Jaipur",
          "Udaipur",
          "Bhopal"
        ]
      },
      {
        "id": "in21",
        "text": "Which sacred river flows from the Himalayas to the Bay of Bengal?",
        "options": [
          "Ganga",
          "Kaveri",
          "Godavari",
          "Yamuna"
        ]
      },
      {
        "id": "in22",
        "text": "Which festival is known as the Festival of Lights in India?",
        "options": [
          "Pongal",
          "Diwali",
          "Holi",
          "Baisakhi"
        ]
      },
      {
        "id": "in23",
        "text": "What is the official currency of India?",
        "options": [
          "Bangladeshi Taka",
          "Nepalese Rupee",
          "Indian Rupee",
          "Sri Lankan Rupee"
        ]
      },
      {
        "id": "in08",
        "text": "Who was India's first Prime Minister?",
        "options": [
          "B R Ambedkar",
          "Sardar Patel",
          "Rajendra Prasad",
          "Jawaharlal Nehru"
        ]
      },
      {
        "id": "in09",
        "text": "Who was India's first President?",
        "options": [
          "S Radhakrishnan",
          "Zakir Husain",
          "Rajendra Prasad",
          "Jawaharlal Nehru"
        ]
      },
      {
        "id": "in10",
        "text": "Which is the largest Indian state by area?",
        "options": [
          "Uttar Pradesh",
          "Rajasthan",
          "Madhya Pradesh",
          "Maharashtra"
        ]
      },
      {
        "id": "in11",
        "text": "Who wrote the national anthem?",
        "options": [
          "Sarojini Naidu",
          "Premchand",
          "Rabindranath Tagore",
          "Bankim Chandra"
        ]
      },
      {
        "id": "in12",
        "text": "Spokes in the Ashoka Chakra?",
        "options": [
          "32",
          "24",
          "22",
          "20"
        ]
      },
      {
        "id": "in13",
        "text": "Which is the smallest Indian state by area?",
        "options": [
          "Goa",
          "Tripura",
          "Kerala",
          "Sikkim"
        ]
      },
      {
        "id": "in14",
        "text": "In which year did the Constitution take effect?",
        "options": [
          "1950",
          "1947",
          "1952",
          "1949"
        ]
      },
      {
        "id": "in24",
        "text": "Which city is known as the Silicon Valley of India?",
        "options": [
          "Bengaluru",
          "Chennai",
          "Hyderabad",
          "Pune"
        ]
      },
      {
        "id": "in25",
        "text": "What is the name of India's national space agency?",
        "options": [
          "HAL",
          "ISRO",
          "BARC",
          "DRDO"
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
          "Surat",
          "Kolkata",
          "Varanasi",
          "Patna"
        ]
      },
      {
        "id": "in15",
        "text": "Who built the Red Fort in Delhi?",
        "options": [
          "Shah Jahan",
          "Aurangzeb",
          "Akbar",
          "Babur"
        ]
      },
      {
        "id": "in16",
        "text": "Which state has the longest mainland coastline?",
        "options": [
          "Tamil Nadu",
          "Maharashtra",
          "Andhra Pradesh",
          "Gujarat"
        ]
      },
      {
        "id": "in17",
        "text": "Who was the first Indian in space?",
        "options": [
          "Sunita Williams",
          "Kalpana Chawla",
          "Rakesh Sharma",
          "Vikram Sarabhai"
        ]
      },
      {
        "id": "in18",
        "text": "Where is Kaziranga National Park?",
        "options": [
          "West Bengal",
          "Odisha",
          "Meghalaya",
          "Assam"
        ]
      },
      {
        "id": "in19",
        "text": "Who founded the Maurya Empire?",
        "options": [
          "Bindusara",
          "Ashoka",
          "Chandragupta Maurya",
          "Samudragupta"
        ]
      },
      {
        "id": "in20",
        "text": "In which year was the Dandi March?",
        "options": [
          "1942",
          "1919",
          "1920",
          "1930"
        ]
      },
      {
        "id": "in28",
        "text": "Who chaired the Drafting Committee of India's Constitution?",
        "options": [
          "Sardar Patel",
          "Rajendra Prasad",
          "B R Ambedkar",
          "K M Munshi"
        ]
      },
      {
        "id": "in29",
        "text": "Which Indian mission landed near the lunar south pole in 2023?",
        "options": [
          "Chandrayaan-1",
          "Aditya-L1",
          "Chandrayaan-3",
          "Mangalyaan"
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
          "Core Program Utility",
          "Computer Personal Unit",
          "Central Power Unit",
          "Central Processing Unit"
        ]
      },
      {
        "id": "tc02",
        "text": "Which company makes the iPhone?",
        "options": [
          "Apple",
          "Google",
          "Nokia",
          "Samsung"
        ]
      },
      {
        "id": "tc03",
        "text": "Which device is used to type?",
        "options": [
          "Printer",
          "Keyboard",
          "Speaker",
          "Monitor"
        ]
      },
      {
        "id": "tc04",
        "text": "Which company developed Windows?",
        "options": [
          "Microsoft",
          "IBM",
          "Intel",
          "Apple"
        ]
      },
      {
        "id": "tc05",
        "text": "What does Wi-Fi mainly provide?",
        "options": [
          "Cooling",
          "Wireless networking",
          "Printing",
          "Charging"
        ]
      },
      {
        "id": "tc06",
        "text": "Which company owns YouTube?",
        "options": [
          "Amazon",
          "Meta",
          "Microsoft",
          "Google"
        ]
      },
      {
        "id": "tc07",
        "text": "Which of these is a web browser?",
        "options": [
          "Linux",
          "Excel",
          "Oracle",
          "Firefox"
        ]
      },
      {
        "id": "tc21",
        "text": "What does USB stand for?",
        "options": [
          "User Storage Box",
          "Ultra Speed Byte",
          "Universal Serial Bus",
          "Unified System Board"
        ]
      },
      {
        "id": "tc22",
        "text": "Which key is used with Ctrl to copy selected text?",
        "options": [
          "C",
          "Z",
          "V",
          "X"
        ]
      },
      {
        "id": "tc23",
        "text": "Which mobile operating system is developed by Google?",
        "options": [
          "Symbian",
          "Windows Mobile",
          "iOS",
          "Android"
        ]
      },
      {
        "id": "tc08",
        "text": "What does RAM stand for?",
        "options": [
          "Rapid Action Memory",
          "Read Access Memory",
          "Random Access Memory",
          "Run All Memory"
        ]
      },
      {
        "id": "tc09",
        "text": "What does URL stand for?",
        "options": [
          "Uniform Resource Locator",
          "Universal Read Link",
          "User Routing Line",
          "Unified Remote Login"
        ]
      },
      {
        "id": "tc10",
        "text": "How many bits are in a byte?",
        "options": [
          "8",
          "32",
          "16",
          "4"
        ]
      },
      {
        "id": "tc11",
        "text": "Which language mainly styles web pages?",
        "options": [
          "C",
          "CSS",
          "HTML",
          "SQL"
        ]
      },
      {
        "id": "tc12",
        "text": "Who is called the father of the computer?",
        "options": [
          "Alan Turing",
          "Tim Berners-Lee",
          "Charles Babbage",
          "Bill Gates"
        ]
      },
      {
        "id": "tc13",
        "text": "Which company owns WhatsApp?",
        "options": [
          "Microsoft",
          "Google",
          "Meta",
          "Apple"
        ]
      },
      {
        "id": "tc14",
        "text": "What does PDF stand for?",
        "options": [
          "Page Design Format",
          "Portable Document Format",
          "Public Document Form",
          "Printed Data File"
        ]
      },
      {
        "id": "tc24",
        "text": "What does HTTP stand for?",
        "options": [
          "Hypertext Transfer Protocol",
          "Hyperlink Transport Program",
          "High Transmission Text Path",
          "Host Terminal Transfer Port"
        ]
      },
      {
        "id": "tc25",
        "text": "Which storage type uses flash memory with no moving parts?",
        "options": [
          "HDD",
          "SSD",
          "Magnetic tape",
          "Floppy disk"
        ]
      },
      {
        "id": "tc26",
        "text": "What does GPU stand for?",
        "options": [
          "Graphical Port User",
          "General Program Utility",
          "Graphics Processing Unit",
          "Global Packet Unit"
        ]
      },
      {
        "id": "tc27",
        "text": "Which programming language runs natively in modern web browsers for interactivity?",
        "options": [
          "JavaScript",
          "SQL",
          "Rust",
          "Swift"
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
          "5",
          "12",
          "8",
          "10"
        ]
      },
      {
        "id": "tc17",
        "text": "Who created the Linux kernel?",
        "options": [
          "Ken Thompson",
          "Linus Torvalds",
          "Guido van Rossum",
          "Dennis Ritchie"
        ]
      },
      {
        "id": "tc18",
        "text": "Who created the C language?",
        "options": [
          "Dennis Ritchie",
          "James Gosling",
          "Bjarne Stroustrup",
          "Guido van Rossum"
        ]
      },
      {
        "id": "tc19",
        "text": "Default port for HTTPS?",
        "options": [
          "21",
          "80",
          "443",
          "25"
        ]
      },
      {
        "id": "tc20",
        "text": "Which data structure works as first in, first out?",
        "options": [
          "Tree",
          "Queue",
          "Graph",
          "Stack"
        ]
      },
      {
        "id": "tc28",
        "text": "Which protocol translates domain names into IP addresses?",
        "options": [
          "FTP",
          "DNS",
          "DHCP",
          "SMTP"
        ]
      },
      {
        "id": "tc29",
        "text": "What is the time complexity of binary search on a sorted array?",
        "options": [
          "O(n)",
          "O(n log n)",
          "O(1)",
          "O(log n)"
        ]
      },
      {
        "id": "tc30",
        "text": "In HTTP status codes, what does 404 mean?",
        "options": [
          "Forbidden",
          "Unauthorized",
          "Not Found",
          "Bad Gateway"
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
