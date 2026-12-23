// 40 verified questions: Sports (20) & India (20)
// Format: [id, category, difficulty, text, [correctOption, wrong1, wrong2, wrong3], 0, explanation]
// Options are shuffled per session before serving to the client.

export const QUIZ_DATA_PART_2 = [
  // === SPORTS (20: 7 easy, 7 medium, 6 hard) ===
  ['sp01', 'Sports', 'easy', 'Players per side on a cricket field?', ['11', '9', '10', '12'], 0, 'A cricket team fields 11 players per side.'],
  ['sp02', 'Sports', 'easy', 'Players per side in football?', ['11', '7', '9', '10'], 0, 'A football team plays with 11 players per side.'],
  ['sp03', 'Sports', 'easy', 'Which sport uses a shuttlecock?', ['Badminton', 'Tennis', 'Squash', 'Hockey'], 0, 'Badminton is played using a racket and shuttlecock.'],
  ['sp04', 'Sports', 'easy', 'Balls in a standard cricket over?', ['6', '4', '5', '8'], 0, 'A standard cricket over consists of 6 legal deliveries.'],
  ['sp05', 'Sports', 'easy', 'Which sport has checkmate?', ['Chess', 'Carrom', 'Ludo', 'Polo'], 0, 'Checkmate wins a game of chess.'],
  ['sp06', 'Sports', 'easy', 'Rings on the Olympic flag?', ['5', '4', '6', '7'], 0, 'The Olympic flag features 5 interlocking rings.'],
  ['sp07', 'Sports', 'easy', 'Which sport is played at Wimbledon?', ['Tennis', 'Golf', 'Cricket', 'Rugby'], 0, 'Wimbledon is the oldest Grand Slam tennis tournament.'],
  ['sp08', 'Sports', 'medium', 'Players per side on a basketball court?', ['5', '6', '7', '4'], 0, 'Each basketball team has 5 players on the court.'],
  ['sp09', 'Sports', 'medium', 'How often are the Summer Olympics held?', ['Every 4 years', 'Every 2 years', 'Every 3 years', 'Every 5 years'], 0, 'The Summer Olympic Games are held every 4 years.'],
  ['sp10', 'Sports', 'medium', 'Which sport is Neeraj Chopra known for?', ['Javelin throw', 'Shot put', 'Discus', 'Long jump'], 0, 'Neeraj Chopra is an Olympic gold medalist in javelin throw.'],
  ['sp11', 'Sports', 'medium', 'Players per side in volleyball?', ['6', '5', '7', '8'], 0, 'Volleyball has 6 players on the court per side.'],
  ['sp12', 'Sports', 'medium', 'Which country won the first FIFA World Cup?', ['Uruguay', 'Brazil', 'Italy', 'Argentina'], 0, 'Uruguay won the inaugural 1930 FIFA World Cup.'],
  ['sp13', 'Sports', 'medium', 'Which sport is PV Sindhu known for?', ['Badminton', 'Tennis', 'Boxing', 'Wrestling'], 0, 'PV Sindhu is an Indian Olympic medalist in badminton.'],
  ['sp14', 'Sports', 'medium', 'Which sport uses the term birdie?', ['Golf', 'Baseball', 'Hockey', 'Boxing'], 0, 'In golf, one stroke under par is called a birdie.'],
  ['sp15', 'Sports', 'hard', 'In which year did India first win the Cricket World Cup?', ['1983', '1975', '1987', '2011'], 0, 'India won its first Cricket World Cup in 1983.'],
  ['sp16', 'Sports', 'hard', 'Length of a cricket pitch?', ['22 yards', '20 yards', '24 yards', '18 yards'], 0, 'A standard cricket pitch is 22 yards long.'],
  ['sp17', 'Sports', 'hard', 'Official marathon distance?', ['42.195 km', '40 km', '45 km', '41.5 km'], 0, 'The official marathon distance is 42.195 km.'],
  ['sp18', 'Sports', 'hard', "India's first individual Olympic gold winner?", ['Abhinav Bindra', 'Neeraj Chopra', 'Leander Paes', 'Milkha Singh'], 0, 'Abhinav Bindra won India’s first individual Olympic gold in 2008.'],
  ['sp19', 'Sports', 'hard', 'Maximum break in snooker without a foul bonus?', ['147', '155', '180', '100'], 0, 'A standard maximum break in snooker is 147.'],
  ['sp20', 'Sports', 'hard', 'Which city hosted the first modern Olympics?', ['Athens', 'Paris', 'London', 'Rome'], 0, 'Athens hosted the first modern Olympics in 1896.'],

  // === INDIA (20: 7 easy, 7 medium, 6 hard) ===
  ['in01', 'India', 'easy', 'What is the capital of India?', ['New Delhi', 'Mumbai', 'Kolkata', 'Chennai'], 0, 'New Delhi is the capital of India.'],
  ['in02', 'India', 'easy', "What is India's national bird?", ['Peacock', 'Parrot', 'Sparrow', 'Eagle'], 0, 'The Indian peacock is the national bird of India.'],
  ['in03', 'India', 'easy', "What is India's national animal?", ['Tiger', 'Lion', 'Elephant', 'Leopard'], 0, 'The Bengal tiger is India’s national animal.'],
  ['in04', 'India', 'easy', 'Colours in the Indian flag stripes and chakra?', ['4', '3', '2', '5'], 0, 'The flag uses 4 colours: saffron, white, green, and navy blue.'],
  ['in05', 'India', 'easy', 'In which city is the Taj Mahal?', ['Agra', 'Delhi', 'Jaipur', 'Lucknow'], 0, 'The Taj Mahal stands in Agra, Uttar Pradesh.'],
  ['in06', 'India', 'easy', "India's Independence Day is on?", ['15 August', '26 January', '2 October', '14 November'], 0, 'India celebrates Independence Day on 15 August.'],
  ['in07', 'India', 'easy', 'Which city is called the Pink City?', ['Jaipur', 'Jodhpur', 'Udaipur', 'Bhopal'], 0, 'Jaipur is popularly known as the Pink City.'],
  ['in08', 'India', 'medium', "Who was India's first Prime Minister?", ['Jawaharlal Nehru', 'Sardar Patel', 'Rajendra Prasad', 'B R Ambedkar'], 0, 'Jawaharlal Nehru served as India’s first Prime Minister.'],
  ['in09', 'India', 'medium', "Who was India's first President?", ['Rajendra Prasad', 'S Radhakrishnan', 'Jawaharlal Nehru', 'Zakir Husain'], 0, 'Dr. Rajendra Prasad was India’s first President.'],
  ['in10', 'India', 'medium', 'Which is the largest Indian state by area?', ['Rajasthan', 'Maharashtra', 'Madhya Pradesh', 'Uttar Pradesh'], 0, 'Rajasthan is India’s largest state by land area.'],
  ['in11', 'India', 'medium', 'Who wrote the national anthem?', ['Rabindranath Tagore', 'Bankim Chandra', 'Sarojini Naidu', 'Premchand'], 0, 'Rabindranath Tagore wrote Jana Gana Mana.'],
  ['in12', 'India', 'medium', 'Spokes in the Ashoka Chakra?', ['24', '20', '22', '32'], 0, 'The Ashoka Chakra has 24 evenly spaced spokes.'],
  ['in13', 'India', 'medium', 'Which is the smallest Indian state by area?', ['Goa', 'Sikkim', 'Tripura', 'Kerala'], 0, 'Goa is the smallest Indian state by area.'],
  ['in14', 'India', 'medium', 'In which year did the Constitution take effect?', ['1950', '1947', '1949', '1952'], 0, 'The Constitution of India took effect on 26 January 1950.'],
  ['in15', 'India', 'hard', 'Who built the Red Fort in Delhi?', ['Shah Jahan', 'Akbar', 'Babur', 'Aurangzeb'], 0, 'Mughal emperor Shah Jahan commissioned the Red Fort in Delhi.'],
  ['in16', 'India', 'hard', 'Which state has the longest mainland coastline?', ['Gujarat', 'Tamil Nadu', 'Andhra Pradesh', 'Maharashtra'], 0, 'Gujarat has India’s longest mainland coastline.'],
  ['in17', 'India', 'hard', 'Who was the first Indian in space?', ['Rakesh Sharma', 'Kalpana Chawla', 'Vikram Sarabhai', 'Sunita Williams'], 0, 'Rakesh Sharma flew to space in 1984 aboard Soyuz T-11.'],
  ['in18', 'India', 'hard', 'Where is Kaziranga National Park?', ['Assam', 'West Bengal', 'Odisha', 'Meghalaya'], 0, 'Kaziranga National Park is located in Assam.'],
  ['in19', 'India', 'hard', 'Who founded the Maurya Empire?', ['Chandragupta Maurya', 'Ashoka', 'Bindusara', 'Samudragupta'], 0, 'Chandragupta Maurya founded the Maurya Empire.'],
  ['in20', 'India', 'hard', 'In which year was the Dandi March?', ['1930', '1920', '1942', '1919'], 0, 'Mahatma Gandhi led the Dandi Salt March in 1930.'],
];
