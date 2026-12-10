import { Types } from 'mongoose';
import { PlayerNameMapping } from '../models/PlayerNameMapping';

export interface NameMappingEntry {
  _id?: string;
  mappingType: 'player' | 'team';
  sourceName: string;
  rawSourceName: string;
  targetName: string;
  teamTag: string;
  isDefault: boolean;
  isActive: boolean;
}

/**
 * Built-in WCC2 -> Real Player Name mappings (always active even before DB seeding).
 * User-defined rules in MongoDB override or extend these defaults seamlessly.
 */
export const DEFAULT_PLAYER_NAME_MAPPINGS: Array<{
  rawSourceName: string;
  targetName: string;
  teamTag: string;
}> = [
  // Updated Chennai Super Kings (CSK 2026) WCC2 Playing XI
  { rawSourceName: 'M Darshan', targetName: 'Sanju Samson', teamTag: 'CSK' },
  { rawSourceName: 'R Gautam', targetName: 'Ruturaj Gaikwad', teamTag: 'CSK' },
  { rawSourceName: 'S Khizarb', targetName: 'Ayush Mhatre', teamTag: 'CSK' },
  { rawSourceName: 'D Bandile', targetName: 'Dewald Brevis', teamTag: 'CSK' },
  { rawSourceName: 'A Madhav', targetName: 'Shivam Dube', teamTag: 'CSK' },
  { rawSourceName: 'J Havon', targetName: 'Jamie Overton', teamTag: 'CSK' },
  { rawSourceName: 'R Javed', targetName: 'Urvil Patel', teamTag: 'CSK' },
  { rawSourceName: 'S Carlisle', targetName: 'Anshul Kamboj', teamTag: 'CSK' },
  { rawSourceName: 'K Aariz', targetName: 'Noor Ahmad', teamTag: 'CSK' },
  { rawSourceName: 'A Hervin', targetName: 'Khaleel Ahmed', teamTag: 'CSK' },
  { rawSourceName: 'K Tariqb', targetName: 'Akeal Hosein', teamTag: 'CSK' },
  // Gujarat Titans (GT) Squad
  { rawSourceName: 'S Gufran', targetName: 'Shubman Gill', teamTag: 'GT' },
  { rawSourceName: 'J Barlow', targetName: 'Jos Buttler', teamTag: 'GT' },
  { rawSourceName: 'S SuyashB', targetName: 'Sai Sudharsan', teamTag: 'GT' },
  { rawSourceName: 'T Bristow', targetName: 'Tom Banton', teamTag: 'GT' },
  { rawSourceName: 'W SamarB', targetName: 'Washington Sundar', teamTag: 'GT' },
  { rawSourceName: 'J YugB', targetName: 'Jayant Yadav', teamTag: 'GT' },
  { rawSourceName: 'Y Jatin', targetName: 'Shahrukh Khan', teamTag: 'GT' },
  { rawSourceName: 'N RudraB', targetName: 'Rahul Tewatia', teamTag: 'GT' },
  { rawSourceName: 'N Sarvesh', targetName: 'Nishant Sindhu', teamTag: 'GT' },
  { rawSourceName: 'A KairavB', targetName: 'Arshad Khan', teamTag: 'GT' },
  { rawSourceName: 'A Kareem', targetName: 'Arshad Khan', teamTag: 'GT' },
  { rawSourceName: 'A Sanket', targetName: 'Manav Suthar', teamTag: 'GT' },
  { rawSourceName: 'K Rethabile', targetName: 'Kagiso Rabada', teamTag: 'GT' },
  { rawSourceName: 'R Khizar', targetName: 'Rashid Khan', teamTag: 'GT' },
  { rawSourceName: 'M ShaanB', targetName: 'Mohammed Siraj', teamTag: 'GT' },
  { rawSourceName: 'P Kunal', targetName: 'Prasidh Krishna', teamTag: 'GT' },
  { rawSourceName: 'L Whitmore', targetName: 'Luke Wood', teamTag: 'GT' },
  { rawSourceName: 'I SanketB', targetName: 'Ishant Sharma', teamTag: 'GT' },
  { rawSourceName: 'K SarveshE', targetName: 'Sai Kishore', teamTag: 'GT' },
  { rawSourceName: 'A DarshanC', targetName: 'Ashok Sharma', teamTag: 'GT' },
  { rawSourceName: 'A KamalB', targetName: 'Gurnoor Brar', teamTag: 'GT' },
  { rawSourceName: 'S Rovin', targetName: 'Sherfane Rutherford', teamTag: 'GT' },
  { rawSourceName: 'D Faizan', targetName: 'Glenn Phillips', teamTag: 'GT' },
  { rawSourceName: 'Z Fletcher', targetName: 'Jason Holder', teamTag: 'GT' },
  // India Short Names -> Full Names
  { rawSourceName: 'R Sharma', targetName: 'Rohit Sharma', teamTag: 'IND' },
  { rawSourceName: 'V Kohli', targetName: 'Virat Kohli', teamTag: 'IND' },
  { rawSourceName: 'S Iyer', targetName: 'Shreyas Iyer', teamTag: 'IND' },
  { rawSourceName: 'T Varma', targetName: 'Tilak Varma', teamTag: 'IND' },
  { rawSourceName: 'M Shami', targetName: 'Mohammed Shami', teamTag: 'IND' },
  { rawSourceName: 'R Jadeja', targetName: 'Ravindra Jadeja', teamTag: 'IND' },
  // Mumbai Indians (MI) Squad
  { rawSourceName: 'R ShaanD', targetName: 'Rohit Sharma', teamTag: 'MI' },
  { rawSourceName: 'T Vedant', targetName: 'Tilak Varma', teamTag: 'MI' },
  { rawSourceName: 'S YashitB', targetName: 'Suryakumar Yadav', teamTag: 'MI' },
  { rawSourceName: 'W Jamison', targetName: 'Will Jacks', teamTag: 'MI' },
  { rawSourceName: 'I KunalB', targetName: 'Ishan Kishan', teamTag: 'MI' },
  { rawSourceName: 'K Suyash', targetName: 'K L Shrijith', teamTag: 'MI' },
  { rawSourceName: 'D MananB', targetName: 'Danish Malewar', teamTag: 'MI' },
  { rawSourceName: 'H Parvez', targetName: 'Hardik Pandya', teamTag: 'MI' },
  { rawSourceName: 'C Bheki', targetName: 'Corbin Bosch', teamTag: 'MI' },
  { rawSourceName: 'M SarmadD', targetName: 'Mitchell Santner', teamTag: 'MI' },
  { rawSourceName: 'D CharanB', targetName: 'Deepak Chahar', teamTag: 'MI' },
  { rawSourceName: 'J Burhan', targetName: 'Jasprit Bumrah', teamTag: 'MI' },
  { rawSourceName: 'A KetanB', targetName: 'Ashwani Kumar', teamTag: 'MI' },
  { rawSourceName: 'A Gulzar', targetName: 'Allah Ghazanfar', teamTag: 'MI' },
  { rawSourceName: 'M RaghavC', targetName: 'Mayank Markande', teamTag: 'MI' },
  { rawSourceName: 'N Daivik', targetName: 'Naman Dhir', teamTag: 'MI' },
  { rawSourceName: 'A Amaan', targetName: 'Atharva Ankolekar', teamTag: 'MI' },
  { rawSourceName: 'A Kairav', targetName: 'Arjun Tendulkar', teamTag: 'MI' },
  { rawSourceName: 'A SanketF', targetName: 'Ashutosh Sharma', teamTag: 'MI' },
  { rawSourceName: 'R Tejas', targetName: 'Robin Minz', teamTag: 'MI' },
  { rawSourceName: 'R Tariq', targetName: 'Raghu Sharma', teamTag: 'MI' },
  { rawSourceName: 'R DhruvB', targetName: 'Rohan Kunnummal', teamTag: 'MI' },
  { rawSourceName: 'H Basit', targetName: 'Hrithik Shokeen', teamTag: 'MI' },
  // Lucknow Super Giants (LSG) Squad
  { rawSourceName: 'N Patrice', targetName: 'Nicholas Pooran', teamTag: 'LSG' },
  { rawSourceName: 'R Piyush', targetName: 'Rishabh Pant', teamTag: 'LSG' },
  { rawSourceName: 'K Ritvik', targetName: 'KL Rahul', teamTag: 'LSG' },
  { rawSourceName: 'D Morrison', targetName: 'David Miller', teamTag: 'LSG' },
  { rawSourceName: 'M Merrick', targetName: 'Mitchell Marsh', teamTag: 'LSG' },
  { rawSourceName: 'M Riaz', targetName: 'Matthew Short', teamTag: 'LSG' },
  { rawSourceName: 'A Bhavesh', targetName: 'Ayush Badoni', teamTag: 'LSG' },
  { rawSourceName: 'A SarmadC', targetName: 'Abdul Samad', teamTag: 'LSG' },
  { rawSourceName: 'H ShaanC', targetName: 'Himmat Singh', teamTag: 'LSG' },
  { rawSourceName: 'A RitvikB', targetName: 'Akshat Raghuwanshi', teamTag: 'LSG' },
  { rawSourceName: 'S Azhar', targetName: 'Shahbaz Ahamad', teamTag: 'LSG' },
  { rawSourceName: 'A Khalid', targetName: 'Arshin Kulkarni', teamTag: 'LSG' },
  { rawSourceName: 'P Yusuf', targetName: 'Prince Yadav', teamTag: 'LSG' },
  { rawSourceName: 'D SamarD', targetName: 'Digvesh Rathi', teamTag: 'LSG' },
  { rawSourceName: 'M Yug', targetName: 'Mayank Yadav', teamTag: 'LSG' },
  { rawSourceName: 'R Bharat', targetName: 'Ravi Bishnoi', teamTag: 'LSG' },
  { rawSourceName: 'S TaimurB', targetName: 'Shardul Thakur', teamTag: 'LSG' },
  { rawSourceName: 'M SarveshC', targetName: 'M. Siddharth', teamTag: 'LSG' },
  { rawSourceName: 'S Hamid', targetName: 'Mohsin Khan', teamTag: 'LSG' },
  { rawSourceName: 'G Bhuvan', targetName: 'Avesh Khan', teamTag: 'LSG' },
  { rawSourceName: 'R SarmadG', targetName: 'Akash Singh', teamTag: 'LSG' },
  { rawSourceName: 'S Girish', targetName: 'Yuvraj Chaudhary', teamTag: 'LSG' },
  { rawSourceName: 'P SamarG', targetName: 'Prithvi Shaw', teamTag: 'LSG' },
  // Rajasthan Royals (RR) Squad
  { rawSourceName: 'J Archer', targetName: 'Jofra Archer', teamTag: 'RR' },
  { rawSourceName: 'W Hasitha', targetName: 'Wanindu Hasaranga', teamTag: 'RR' },
  { rawSourceName: 'L Phumlani', targetName: 'Lhuan-dre Pretorius', teamTag: 'RR' },
  { rawSourceName: 'R Rorisang', targetName: 'Ryan Rickelton', teamTag: 'RR' },
  { rawSourceName: 'L Fairchild', targetName: 'Lockie Ferguson', teamTag: 'RR' },
  { rawSourceName: 'A Marlow', targetName: 'Adam Milne', teamTag: 'RR' },
  { rawSourceName: 'C CharanC', targetName: 'Cooper Connolly', teamTag: 'RR' },
  { rawSourceName: 'S DevrajB', targetName: 'Shubham Dubey', teamTag: 'RR' },
  { rawSourceName: 'V KashitB', targetName: 'Vaibhav Sooryavanshi', teamTag: 'RR' },
  { rawSourceName: 'V PrithviB', targetName: 'Vansh Bedi', teamTag: 'RR' },
  { rawSourceName: 'S MahirB', targetName: 'Sandeep Sharma', teamTag: 'RR' },
  { rawSourceName: 'Y ParthD', targetName: 'Yudhvir Singh', teamTag: 'RR' },
  { rawSourceName: 'H RehanB', targetName: 'Harshit Rana', teamTag: 'RR' },
  { rawSourceName: 'B SanketG', targetName: 'Brijesh Sharma', teamTag: 'RR' },
  { rawSourceName: 'K Faris', targetName: 'Kumar Kartikeya', teamTag: 'RR' },
  { rawSourceName: 'A RaghavB', targetName: 'Anukul Roy', teamTag: 'RR' },
  { rawSourceName: 'A SarveshB', targetName: 'Aman Rao', teamTag: 'RR' },
  { rawSourceName: 'S DanishC', targetName: 'Nitish Rana', teamTag: 'RR' },
  { rawSourceName: 'T Vivaan', targetName: 'Tanush Kotian', teamTag: 'RR' },
  { rawSourceName: 'H DhruvC', targetName: 'Harsh Dubey', teamTag: 'RR' },
  { rawSourceName: 'N BokangB', targetName: 'Nandre Burger', teamTag: 'RR' },
  // Sunrisers Hyderabad (SRH) Squad
  { rawSourceName: 'T Hawthorne', targetName: 'Travis Head', teamTag: 'SRH' },
  { rawSourceName: 'T Bennett', targetName: 'Trent Boult', teamTag: 'SRH' },
  { rawSourceName: 'J Everett', targetName: 'Jack Edwards', teamTag: 'SRH' },
  { rawSourceName: 'B Crawford', targetName: 'Brydon Carse', teamTag: 'SRH' },
  { rawSourceName: 'S Naman', targetName: 'Sunil Narine', teamTag: 'SRH' },
  { rawSourceName: 'H ParthC', targetName: 'Harshal Patel', teamTag: 'SRH' },
  { rawSourceName: 'J Uday', targetName: 'Jaydev Unadkat', teamTag: 'SRH' },
  { rawSourceName: 'R Chirag', targetName: 'Rahul Chahar', teamTag: 'SRH' },
  { rawSourceName: 'S MokshB', targetName: 'Shivam Mavi', teamTag: 'SRH' },
  { rawSourceName: 'A Vihaan', targetName: 'Aniket Verma', teamTag: 'SRH' },
  { rawSourceName: 'A RitvikC', targetName: 'Abhinav Manohar', teamTag: 'SRH' },
  { rawSourceName: 'A PranayD', targetName: 'Angkrish Raghuvanshi', teamTag: 'SRH' },
  { rawSourceName: 'S Samar', targetName: 'Salil Arora', teamTag: 'SRH' },
  { rawSourceName: 'R Mubashir', targetName: 'Kumar Kushagra', teamTag: 'SRH' },
  { rawSourceName: 'S KetanC', targetName: 'Simarjeet Singh', teamTag: 'SRH' },
  { rawSourceName: 'P Harit', targetName: 'Sakib Hussain', teamTag: 'SRH' },
  { rawSourceName: 'K Yashit', targetName: 'Kartik Tyagi', teamTag: 'SRH' },
  { rawSourceName: 'M KareemB', targetName: 'Zeeshan Ansari', teamTag: 'SRH' },
  { rawSourceName: 'M KhalidB', targetName: 'Mukesh Kumar', teamTag: 'SRH' },
  { rawSourceName: 'R Bilal', targetName: 'Raj Angad Bawa', teamTag: 'SRH' },
  // Kolkata Knight Riders (KKR) Squad
  { rawSourceName: 'P Creswell', targetName: 'Pat Cummins', teamTag: 'KKR' },
  { rawSourceName: 'F Ainsley', targetName: 'Finn Allen', teamTag: 'KKR' },
  { rawSourceName: 'A Nkosi', targetName: 'Anrich Nortje', teamTag: 'KKR' },
  { rawSourceName: 'A Rizwan', targetName: 'Ajinkya Rahane', teamTag: 'KKR' },
  { rawSourceName: 'M Prithvi', targetName: 'Manish Pandey', teamTag: 'KKR' },
  { rawSourceName: 'T DaivikC', targetName: 'Tejasvi Dahiya', teamTag: 'KKR' },
  { rawSourceName: 'V Chetan', targetName: 'Varun Chakaravarthy', teamTag: 'KKR' },
  { rawSourceName: 'P ShaanG', targetName: 'Prashant Solanki', teamTag: 'KKR' },
  { rawSourceName: 'U Mahir', targetName: 'Umran Malik', teamTag: 'KKR' },
  { rawSourceName: 'V Ishan', targetName: 'Venkatesh Iyer', teamTag: 'KKR' },
  { rawSourceName: 'M Moksh', targetName: 'Mohit Sharma', teamTag: 'KKR' },
  { rawSourceName: 'S RizwanB', targetName: 'Sarthak Ranjan', teamTag: 'KKR' },
  { rawSourceName: 'V ShaanE', targetName: 'Vijay Shankar', teamTag: 'KKR' },
  { rawSourceName: 'P Vineet', targetName: 'Rinku Singh', teamTag: 'KKR' },
  { rawSourceName: 'A Naeem', targetName: 'Auqib Nabi', teamTag: 'KKR' },
  { rawSourceName: 'D KairavC', targetName: 'Daksh Kamra', teamTag: 'KKR' },
  { rawSourceName: 'N TejasB', targetName: 'Naman Tiwari', teamTag: 'KKR' },
  { rawSourceName: 'R Phaedon', targetName: 'Rovman Powell', teamTag: 'KKR' },
  { rawSourceName: 'A SarveshF', targetName: 'Ramandeep Singh', teamTag: 'KKR' },
  { rawSourceName: 'V KashifB', targetName: 'Luvnith Sisodia', teamTag: 'KKR' },
  // Punjab Kings (PBKS) Squad
  { rawSourceName: 'Q Dhruv', targetName: 'Quinton de Kock', teamTag: 'PBKS' },
  { rawSourceName: 'M Owais', targetName: 'Mitchell Owen', teamTag: 'PBKS' },
  { rawSourceName: 'M Somerton', targetName: 'Marcus Stoinis', teamTag: 'PBKS' },
  { rawSourceName: 'K Joplin', targetName: 'Kyle Jamieson', teamTag: 'PBKS' },
  { rawSourceName: 'K Mandla', targetName: 'Kwena Maphaka', teamTag: 'PBKS' },
  { rawSourceName: 'Y ChiragB', targetName: 'Yuzvendra Chahal', teamTag: 'PBKS' },
  { rawSourceName: 'H PranayB', targetName: 'Harnoor Pannu', teamTag: 'PBKS' },
  { rawSourceName: 'P Azeem', targetName: 'Priyansh Arya', teamTag: 'PBKS' },
  { rawSourceName: 'P Arhaan', targetName: 'Pyla Avinash', teamTag: 'PBKS' },
  { rawSourceName: 'S SamarE', targetName: 'Shashank Singh', teamTag: 'PBKS' },
  { rawSourceName: 'A SuyashD', targetName: 'Arshdeep Singh', teamTag: 'PBKS' },
  { rawSourceName: 'P DarshanB', targetName: 'Pravin Dubey', teamTag: 'PBKS' },
  { rawSourceName: 'M Kabir', targetName: 'Musheer Khan', teamTag: 'PBKS' },
  { rawSourceName: 'M YusufB', targetName: 'Mangesh Yadav', teamTag: 'PBKS' },
  { rawSourceName: 'M SarmadB', targetName: 'Mayank Dagar', teamTag: 'PBKS' },
  { rawSourceName: 'V KabirB', targetName: 'Vijaykumar Vyshak', teamTag: 'PBKS' },
  { rawSourceName: 'S Kiaan', targetName: 'Suyash Sharma', teamTag: 'PBKS' },
  { rawSourceName: 'S Devraj', targetName: 'Suryansh Shedge', teamTag: 'PBKS' },
  { rawSourceName: 'S SarveshD', targetName: 'Swapnil Singh', teamTag: 'PBKS' },
  { rawSourceName: 'V VivaanB', targetName: 'Vishnu Vinod', teamTag: 'PBKS' },
  { rawSourceName: 'S Kamal', targetName: 'Sameer Rizvi', teamTag: 'PBKS' },
  { rawSourceName: 'S ShaanF', targetName: 'Prabhsimran Singh', teamTag: 'PBKS' },
  { rawSourceName: 'B DevrajC', targetName: 'Ben Dwarshuis', teamTag: 'PBKS' },
  // Royal Challengers Bengaluru (RCB) Squad
  { rawSourceName: 'T Stanhope', targetName: 'Tim Seifert', teamTag: 'RCB' },
  { rawSourceName: 'J Carrington', targetName: 'Jordan Cox', teamTag: 'RCB' },
  { rawSourceName: 'T Dalton', targetName: 'Tim David', teamTag: 'RCB' },
  { rawSourceName: 'L Nhlanhla', targetName: 'Lungi Ngidi', teamTag: 'RCB' },
  { rawSourceName: 'J Hargreaves', targetName: 'Josh Hazlewood', teamTag: 'RCB' },
  { rawSourceName: 'J Drayton', targetName: 'Jacob Duffy', teamTag: 'RCB' },
  { rawSourceName: 'C Granger', targetName: 'Cameron Green', teamTag: 'RCB' },
  { rawSourceName: 'D ParvezB', targetName: 'Devdutt Padikkal', teamTag: 'RCB' },
  { rawSourceName: 'V Omkar', targetName: 'Vicky Ostwal', teamTag: 'RCB' },
  { rawSourceName: 'B KiaanB', targetName: 'Bhuvneshwar Kumar', teamTag: 'RCB' },
  { rawSourceName: 'K PranayC', targetName: 'Krunal Pandya', teamTag: 'RCB' },
  { rawSourceName: 'Y SanketE', targetName: 'Yash Dayal', teamTag: 'RCB' },
  { rawSourceName: 'T DanishB', targetName: 'Tushar Deshpande', teamTag: 'RCB' },
  { rawSourceName: 'A Danish', targetName: 'Akash Deep', teamTag: 'RCB' },
  { rawSourceName: 'M SanketC', targetName: 'Rasikh Salam', teamTag: 'RCB' },
  { rawSourceName: 'M Ketan', targetName: 'Kanishk Chouhan', teamTag: 'RCB' },
  { rawSourceName: 'S Irfan', targetName: 'Shreyas Iyer', teamTag: 'RCB' },
  { rawSourceName: 'S Raghav', targetName: 'Swastik Chikara', teamTag: 'RCB' },
  { rawSourceName: 'R ParthB', targetName: 'Rajat Patidar', teamTag: 'RCB' },
  { rawSourceName: 'S RehanC', targetName: 'Vihaan Malhotra', teamTag: 'RCB' },
  // Delhi Capitals (DC) Squad
  { rawSourceName: 'M Sinclair', targetName: 'Mitchell Starc', teamTag: 'DC' },
  { rawSourceName: 'B Dawkins', targetName: 'Ben Duckett', teamTag: 'DC' },
  { rawSourceName: 'P Nipun', targetName: 'Pathum Nissanka', teamTag: 'DC' },
  { rawSourceName: 'M Bokang', targetName: 'Matthew Breetzke', teamTag: 'DC' },
  { rawSourceName: 'N Thisara', targetName: 'Nuwan Thushara', teamTag: 'DC' },
  { rawSourceName: 'X Brierley', targetName: 'Xavier Bartlett', teamTag: 'DC' },
  { rawSourceName: 'E Muzammil', targetName: 'Eshan Malinga', teamTag: 'DC' },
  { rawSourceName: 'M Sedgewick', targetName: 'Jacob Bethell', teamTag: 'DC' },
  { rawSourceName: 'N Rehan', targetName: 'Nitish Rana', teamTag: 'DC' },
  { rawSourceName: 'K Nakul', targetName: 'Karun Nair', teamTag: 'DC' },
  { rawSourceName: 'A Rudra', targetName: 'Abhishek Porel', teamTag: 'DC' },
  { rawSourceName: 'A Parth', targetName: 'Axar Patel', teamTag: 'DC' },
  { rawSourceName: 'A Manan', targetName: 'Ajay Mandal', teamTag: 'DC' },
  { rawSourceName: 'M Tanay', targetName: 'Madhav Tiwari', teamTag: 'DC' },
  { rawSourceName: 'T Navid', targetName: 'T Natarajan', teamTag: 'DC' },
  { rawSourceName: 'Y TanayB', targetName: 'Yash Thakur', teamTag: 'DC' },
  { rawSourceName: 'A SuyashE', targetName: 'Abhinandan Singh', teamTag: 'DC' },
  { rawSourceName: 'K ChiragC', targetName: 'Kuldeep Yadav', teamTag: 'DC' },
  { rawSourceName: 'S SarmadF', targetName: 'Vipraj Nigam', teamTag: 'DC' },
  { rawSourceName: 'O TanayC', targetName: 'Darshan Nalkande', teamTag: 'DC' },
];

/**
 * Built-in WCC2 / Scorecard Team Names -> Real IPL & International Team Names.
 */
export const DEFAULT_TEAM_NAME_MAPPINGS: Array<{
  rawSourceName: string;
  targetName: string;
  teamTag: string;
}> = [
  // Chennai Super Kings
  { rawSourceName: 'Chennai', targetName: 'Chennai Super Kings', teamTag: 'IPL' },
  { rawSourceName: 'CSK', targetName: 'Chennai Super Kings', teamTag: 'IPL' },
  { rawSourceName: 'CHE', targetName: 'Chennai Super Kings', teamTag: 'IPL' },
  { rawSourceName: 'Chennai Lions', targetName: 'Chennai Super Kings', teamTag: 'WCC2' },
  { rawSourceName: 'Chennai Kings', targetName: 'Chennai Super Kings', teamTag: 'WCC2' },
  { rawSourceName: 'Chennai Warriors', targetName: 'Chennai Super Kings', teamTag: 'WCC2' },
  { rawSourceName: 'Chepauk', targetName: 'Chennai Super Kings', teamTag: 'WCC2' },
  { rawSourceName: 'Super Kings', targetName: 'Chennai Super Kings', teamTag: 'WCC2' },
  { rawSourceName: 'Madras', targetName: 'Chennai Super Kings', teamTag: 'WCC2' },
  { rawSourceName: 'Madras Lions', targetName: 'Chennai Super Kings', teamTag: 'WCC2' },
  { rawSourceName: 'MDS', targetName: 'Chennai Super Kings', teamTag: 'WCC2' },

  // Mumbai Indians
  { rawSourceName: 'Mumbai', targetName: 'Mumbai Indians', teamTag: 'IPL' },
  { rawSourceName: 'MI', targetName: 'Mumbai Indians', teamTag: 'IPL' },
  { rawSourceName: 'MUM', targetName: 'Mumbai Indians', teamTag: 'WCC2' },
  { rawSourceName: 'Mumbai Champs', targetName: 'Mumbai Indians', teamTag: 'WCC2' },
  { rawSourceName: 'Mumbai Warriors', targetName: 'Mumbai Indians', teamTag: 'WCC2' },
  { rawSourceName: 'Mumbai Titans', targetName: 'Mumbai Indians', teamTag: 'WCC2' },
  { rawSourceName: 'Bombay', targetName: 'Mumbai Indians', teamTag: 'WCC2' },

  // Royal Challengers Bengaluru
  { rawSourceName: 'Bangalore', targetName: 'Royal Challengers Bengaluru', teamTag: 'IPL' },
  { rawSourceName: 'Bengaluru', targetName: 'Royal Challengers Bengaluru', teamTag: 'IPL' },
  { rawSourceName: 'RCB', targetName: 'Royal Challengers Bengaluru', teamTag: 'IPL' },
  { rawSourceName: 'BLR', targetName: 'Royal Challengers Bengaluru', teamTag: 'WCC2' },
  { rawSourceName: 'Royal Challengers Bangalore', targetName: 'Royal Challengers Bengaluru', teamTag: 'IPL' },
  { rawSourceName: 'Royal Challengers', targetName: 'Royal Challengers Bengaluru', teamTag: 'WCC2' },
  { rawSourceName: 'Bangalore Challengers', targetName: 'Royal Challengers Bengaluru', teamTag: 'WCC2' },
  { rawSourceName: 'Bangalore Blasters', targetName: 'Royal Challengers Bengaluru', teamTag: 'WCC2' },
  { rawSourceName: 'Bangalore Royals', targetName: 'Royal Challengers Bengaluru', teamTag: 'WCC2' },

  // Kolkata Knight Riders
  { rawSourceName: 'Kolkata', targetName: 'Kolkata Knight Riders', teamTag: 'IPL' },
  { rawSourceName: 'KKR', targetName: 'Kolkata Knight Riders', teamTag: 'IPL' },
  { rawSourceName: 'KOL', targetName: 'Kolkata Knight Riders', teamTag: 'WCC2' },
  { rawSourceName: 'Kolkata Knights', targetName: 'Kolkata Knight Riders', teamTag: 'WCC2' },
  { rawSourceName: 'Kolkata Riders', targetName: 'Kolkata Knight Riders', teamTag: 'WCC2' },
  { rawSourceName: 'Knight Riders', targetName: 'Kolkata Knight Riders', teamTag: 'WCC2' },

  // Delhi Capitals
  { rawSourceName: 'Delhi', targetName: 'Delhi Capitals', teamTag: 'IPL' },
  { rawSourceName: 'DC', targetName: 'Delhi Capitals', teamTag: 'IPL' },
  { rawSourceName: 'DEL', targetName: 'Delhi Capitals', teamTag: 'WCC2' },
  { rawSourceName: 'DD', targetName: 'Delhi Capitals', teamTag: 'IPL' },
  { rawSourceName: 'Delhi Daredevils', targetName: 'Delhi Capitals', teamTag: 'IPL' },
  { rawSourceName: 'Delhi Devils', targetName: 'Delhi Capitals', teamTag: 'WCC2' },
  { rawSourceName: 'Delhi Lions', targetName: 'Delhi Capitals', teamTag: 'WCC2' },

  // Sunrisers Hyderabad
  { rawSourceName: 'Hyderabad', targetName: 'Sunrisers Hyderabad', teamTag: 'IPL' },
  { rawSourceName: 'SRH', targetName: 'Sunrisers Hyderabad', teamTag: 'IPL' },
  { rawSourceName: 'HYD', targetName: 'Sunrisers Hyderabad', teamTag: 'WCC2' },
  { rawSourceName: 'Sunrisers', targetName: 'Sunrisers Hyderabad', teamTag: 'IPL' },
  { rawSourceName: 'Hyderabad Eagles', targetName: 'Sunrisers Hyderabad', teamTag: 'WCC2' },
  { rawSourceName: 'Hyderabad Sunrisers', targetName: 'Sunrisers Hyderabad', teamTag: 'WCC2' },
  { rawSourceName: 'Deccan', targetName: 'Sunrisers Hyderabad', teamTag: 'WCC2' },

  // Rajasthan Royals
  { rawSourceName: 'Rajasthan', targetName: 'Rajasthan Royals', teamTag: 'IPL' },
  { rawSourceName: 'RR', targetName: 'Rajasthan Royals', teamTag: 'IPL' },
  { rawSourceName: 'RAJ', targetName: 'Rajasthan Royals', teamTag: 'WCC2' },
  { rawSourceName: 'Jaipur', targetName: 'Rajasthan Royals', teamTag: 'WCC2' },
  { rawSourceName: 'Rajasthan Kings', targetName: 'Rajasthan Royals', teamTag: 'WCC2' },

  // Punjab Kings
  { rawSourceName: 'Punjab', targetName: 'Punjab Kings', teamTag: 'IPL' },
  { rawSourceName: 'PBKS', targetName: 'Punjab Kings', teamTag: 'IPL' },
  { rawSourceName: 'KXIP', targetName: 'Punjab Kings', teamTag: 'IPL' },
  { rawSourceName: 'PUN', targetName: 'Punjab Kings', teamTag: 'WCC2' },
  { rawSourceName: 'Kings XI Punjab', targetName: 'Punjab Kings', teamTag: 'IPL' },
  { rawSourceName: 'Punjab Lions', targetName: 'Punjab Kings', teamTag: 'WCC2' },
  { rawSourceName: 'Mohali', targetName: 'Punjab Kings', teamTag: 'WCC2' },

  // Gujarat Titans
  { rawSourceName: 'Gujarat', targetName: 'Gujarat Titans', teamTag: 'IPL' },
  { rawSourceName: 'GT', targetName: 'Gujarat Titans', teamTag: 'IPL' },
  { rawSourceName: 'GUJ', targetName: 'Gujarat Titans', teamTag: 'WCC2' },
  { rawSourceName: 'Gujarat Giants', targetName: 'Gujarat Titans', teamTag: 'WCC2' },
  { rawSourceName: 'Gujarat Lions', targetName: 'Gujarat Titans', teamTag: 'WCC2' },
  { rawSourceName: 'Ahmedabad', targetName: 'Gujarat Titans', teamTag: 'WCC2' },

  // Lucknow Super Giants
  { rawSourceName: 'Lucknow', targetName: 'Lucknow Super Giants', teamTag: 'IPL' },
  { rawSourceName: 'LSG', targetName: 'Lucknow Super Giants', teamTag: 'IPL' },
  { rawSourceName: 'LCK', targetName: 'Lucknow Super Giants', teamTag: 'WCC2' },
  { rawSourceName: 'LKN', targetName: 'Lucknow Super Giants', teamTag: 'WCC2' },
  { rawSourceName: 'Lucknow Giants', targetName: 'Lucknow Super Giants', teamTag: 'WCC2' },
  { rawSourceName: 'Lucknow Nawabs', targetName: 'Lucknow Super Giants', teamTag: 'WCC2' },
];

export const CSK_CANONICAL_NAME = 'Chennai Super Kings';
export const CSK_PLAYER_NAMES_SET = new Set<string>([
  ...DEFAULT_PLAYER_NAME_MAPPINGS.map((m) => m.targetName.toLowerCase()),
  'sanju samson', 's samson', 'm darshan',
  'ruturaj gaikwad', 'r gaikwad', 'r gautam',
  'ayush mhatre', 'a mhatre', 's khizarb',
  'dewald brevis', 'd brevis', 'd bandile',
  'shivam dube', 's dube', 'a madhav',
  'jamie overton', 'j overton', 'j havon',
  'urvil patel', 'u patel', 'r javed',
  'anshul kamboj', 'a kamboj', 's carlisle',
  'noor ahmad', 'n ahmad', 'k aariz',
  'khaleel ahmed', 'k ahmed', 'a hervin',
  'akeal hosein', 'a hosein', 'k tariqb',
]);

export interface CskSquadPlayerProfile {
  fullName: string;
  country: string;
  nationalTeamId: string;
  iplTeamId: 'IPL_CSK';
  aliases: string[];
}

export const CSK_SQUAD_PLAYER_PROFILES: CskSquadPlayerProfile[] = [
  { fullName: 'Sanju Samson', country: 'India', nationalTeamId: 'INT_IND', iplTeamId: 'IPL_CSK', aliases: ['sanju samson', 's samson', 'm darshan'] },
  { fullName: 'Ruturaj Gaikwad', country: 'India', nationalTeamId: 'INT_IND', iplTeamId: 'IPL_CSK', aliases: ['ruturaj gaikwad', 'r gaikwad', 'r gautam'] },
  { fullName: 'Ayush Mhatre', country: 'India', nationalTeamId: 'INT_IND', iplTeamId: 'IPL_CSK', aliases: ['ayush mhatre', 'a mhatre', 's khizarb'] },
  { fullName: 'Dewald Brevis', country: 'South Africa', nationalTeamId: 'INT_RSA', iplTeamId: 'IPL_CSK', aliases: ['dewald brevis', 'd brevis', 'd bandile'] },
  { fullName: 'Shivam Dube', country: 'India', nationalTeamId: 'INT_IND', iplTeamId: 'IPL_CSK', aliases: ['shivam dube', 's dube', 'a madhav'] },
  { fullName: 'Jamie Overton', country: 'England', nationalTeamId: 'INT_ENG', iplTeamId: 'IPL_CSK', aliases: ['jamie overton', 'j overton', 'j havon'] },
  { fullName: 'Urvil Patel', country: 'India', nationalTeamId: 'INT_IND', iplTeamId: 'IPL_CSK', aliases: ['urvil patel', 'u patel', 'r javed'] },
  { fullName: 'Anshul Kamboj', country: 'India', nationalTeamId: 'INT_IND', iplTeamId: 'IPL_CSK', aliases: ['anshul kamboj', 'a kamboj', 's carlisle'] },
  { fullName: 'Noor Ahmad', country: 'Afghanistan', nationalTeamId: 'INT_AFG', iplTeamId: 'IPL_CSK', aliases: ['noor ahmad', 'n ahmad', 'k aariz'] },
  { fullName: 'Khaleel Ahmed', country: 'India', nationalTeamId: 'INT_IND', iplTeamId: 'IPL_CSK', aliases: ['khaleel ahmed', 'k ahmed', 'a hervin'] },
  { fullName: 'Akeal Hosein', country: 'West Indies', nationalTeamId: 'INT_WI', iplTeamId: 'IPL_CSK', aliases: ['akeal hosein', 'a hosein', 'k tariqb'] },
];

const CSK_PROFILE_LOOKUP = new Map<string, CskSquadPlayerProfile>();
for (const profile of CSK_SQUAD_PLAYER_PROFILES) {
  CSK_PROFILE_LOOKUP.set(profile.fullName.toLowerCase(), profile);
  for (const alias of profile.aliases) {
    CSK_PROFILE_LOOKUP.set(alias.toLowerCase(), profile);
  }
}

/**
 * Look up CSK squad profile by canonical name, short form, or WCC2 alias.
 */
export function getCskPlayerProfile(name?: string | null): CskSquadPlayerProfile | null {
  if (!name || typeof name !== 'string') return null;
  const normalized = NameMappingService.normalizeKey(name);
  if (!normalized) return null;
  return CSK_PROFILE_LOOKUP.get(normalized) || null;
}

/**
 * Ensure every existing MongoDB Player record matching any CSK XI player gets `iplTeamId: 'IPL_CSK'`
 * and belongs to CSK's roster.
 */
export async function syncCskSquadTeamAssignments(userId?: any): Promise<{ updatedPlayers: number; updatedTeams: number }> {
  const { Player } = await import('../models/Player');
  const { Team } = await import('../models/Team');

  const query: any = userId ? { createdBy: userId } : {};
  const players = await Player.find(query);

  let updatedPlayers = 0;
  const cskPlayerIdsByOwner = new Map<string, Types.ObjectId[]>();

  for (const p of players) {
    const candidates = [p.name, p.fullName, ...(Array.isArray(p.aliases) ? p.aliases : [])];
    let matchedProfile: CskSquadPlayerProfile | null = null;
    for (const c of candidates) {
      const found = getCskPlayerProfile(c);
      if (found) {
        matchedProfile = found;
        break;
      }
    }
    if (!matchedProfile) continue;

    let changed = false;
    if (p.iplTeamId !== 'IPL_CSK') {
      p.iplTeamId = 'IPL_CSK';
      changed = true;
    }
    if (!p.fullName) {
      p.fullName = matchedProfile.fullName;
      changed = true;
    }
    if (!p.country || (matchedProfile.country !== 'India' && p.country === 'India')) {
      p.country = matchedProfile.country;
      changed = true;
    }
    if (!p.nationalTeamId || (matchedProfile.nationalTeamId !== 'INT_IND' && p.nationalTeamId === 'INT_IND')) {
      p.nationalTeamId = matchedProfile.nationalTeamId;
      changed = true;
    }

    if (changed) {
      await p.save();
      updatedPlayers++;
    }

    const ownerKey = p.createdBy ? p.createdBy.toString() : 'global';
    const arr = cskPlayerIdsByOwner.get(ownerKey) || [];
    arr.push(p._id as Types.ObjectId);
    cskPlayerIdsByOwner.set(ownerKey, arr);
  }

  let updatedTeams = 0;
  const iplTeamFilter: any = {
    ...(userId ? { createdBy: userId } : {}),
    $or: [{ teamId: /^IPL_/i }, { teamType: 'ipl' }],
  };
  const iplTeams = await Team.find(iplTeamFilter);
  const allCskIds = new Set(Array.from(cskPlayerIdsByOwner.values()).flat().map((id) => id.toString()));

  for (const team of iplTeams) {
    const isCsk = team.teamId === 'IPL_CSK' || /chennai\s+super\s+kings/i.test(team.name || '');
    const ownerKey = (team as any).createdBy ? (team as any).createdBy.toString() : 'global';
    const ownerCskIds = cskPlayerIdsByOwner.get(ownerKey) || [];

    if (isCsk) {
      const existingSet = new Set((team.players || []).map((id: any) => id.toString()));
      let teamChanged = false;
      for (const pId of ownerCskIds) {
        if (!existingSet.has(pId.toString())) {
          team.players.push(pId);
          existingSet.add(pId.toString());
          teamChanged = true;
        }
      }
      if (teamChanged) {
        await team.save();
        updatedTeams++;
      }
    } else if (Array.isArray(team.players) && team.players.length > 0 && allCskIds.size > 0) {
      const filtered = team.players.filter((id: any) => !allCskIds.has(id.toString()));
      if (filtered.length !== team.players.length) {
        team.players = filtered as any;
        await team.save();
        updatedTeams++;
      }
    }
  }

  return { updatedPlayers, updatedTeams };
}

export class NameMappingService {
  /**
   * Normalize a name for resilient lookup:
   * - trims whitespace
   * - strips dots/hyphens/underscores
   * - collapses internal multiple spaces
   * - lowercases
   */
  public static normalizeKey(raw: string): string {
    if (!raw || typeof raw !== 'string') return '';
    return raw
      .trim()
      .replace(/[.\-_]/g, ' ')
      .replace(/\s+/g, ' ')
      .toLowerCase();
  }

  private static escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /**
   * Build merged lookup maps (Built-in defaults + Global DB rules + User DB rules).
   */
  public async getMergedMappings(
    userId?: any,
    filterType?: 'player' | 'team'
  ): Promise<{
    lookup: Map<string, string>;
    playerLookup: Map<string, string>;
    teamLookup: Map<string, string>;
    entries: NameMappingEntry[];
  }> {
    const playerLookup = new Map<string, string>();
    const teamLookup = new Map<string, string>();
    const entriesByCompositeKey = new Map<string, NameMappingEntry>();

    // 1. Built-in defaults
    for (const def of DEFAULT_PLAYER_NAME_MAPPINGS) {
      const key = NameMappingService.normalizeKey(def.rawSourceName);
      if (!key) continue;
      playerLookup.set(key, def.targetName);
      entriesByCompositeKey.set(`player:${key}`, {
        mappingType: 'player',
        sourceName: key,
        rawSourceName: def.rawSourceName,
        targetName: def.targetName,
        teamTag: def.teamTag,
        isDefault: true,
        isActive: true,
      });
    }

    for (const def of DEFAULT_TEAM_NAME_MAPPINGS) {
      const key = NameMappingService.normalizeKey(def.rawSourceName);
      if (!key) continue;
      teamLookup.set(key, def.targetName);
      entriesByCompositeKey.set(`team:${key}`, {
        mappingType: 'team',
        sourceName: key,
        rawSourceName: def.rawSourceName,
        targetName: def.targetName,
        teamTag: def.teamTag,
        isDefault: true,
        isActive: true,
      });
    }

    // 2. Database mappings (if DB connected)
    try {
      const orFilters: any[] = [{ createdBy: null }, { createdBy: { $exists: false } }];
      if (userId && Types.ObjectId.isValid(String(userId))) {
        orFilters.push({ createdBy: new Types.ObjectId(String(userId)) });
      }

      const dbDocs = await PlayerNameMapping.find({
        $or: orFilters,
      })
        .sort({ createdBy: 1, updatedAt: -1 })
        .lean();

      for (const doc of dbDocs) {
        const mType: 'player' | 'team' = doc.mappingType === 'team' ? 'team' : 'player';
        const key = NameMappingService.normalizeKey(doc.sourceName || doc.rawSourceName);
        if (!key) continue;

        const targetMap = mType === 'team' ? teamLookup : playerLookup;
        if (doc.isActive === false) {
          targetMap.delete(key);
        } else {
          targetMap.set(key, doc.targetName);
        }

        entriesByCompositeKey.set(`${mType}:${key}`, {
          _id: doc._id.toString(),
          mappingType: mType,
          sourceName: key,
          rawSourceName: doc.rawSourceName,
          targetName: doc.targetName,
          teamTag: doc.teamTag || (mType === 'team' ? 'Team' : 'Custom'),
          isDefault: Boolean(doc.isDefault),
          isActive: doc.isActive !== false,
        });
      }
    } catch {
      // Safe fallback to built-in defaults when running in unit tests / offline mode
    }

    const allEntries = Array.from(entriesByCompositeKey.values());
    const entries = filterType ? allEntries.filter((e) => e.mappingType === filterType) : allEntries;
    const lookup = filterType === 'team' ? teamLookup : playerLookup;

    return {
      lookup,
      playerLookup,
      teamLookup,
      entries,
    };
  }

  /**
   * Resolve a single raw player or team name against the lookup map (also splits slash-joined names & normalizes CSK casing).
   */
  public resolveName(rawName: string | null | undefined, lookup: Map<string, string>): string {
    if (!rawName || typeof rawName !== 'string') return rawName || '';
    const trimmed = rawName.trim();
    if (!trimmed) return '';

    // Handle slash-separated combined fielder strings e.g. "A Hervin / K Aariz"
    if (trimmed.includes('/')) {
      return trimmed
        .split('/')
        .map((part) => this.resolveName(part.trim(), lookup))
        .filter(Boolean)
        .join(' / ');
    }

    // Strip optional (c) / (wk) / (vc) suffixes temporarily during lookup while preserving clean name
    const suffixMatch = trimmed.match(/^(.*?)(\s*\((?:c|wk|vc|c\s*&\s*wk)\))$/i);
    const baseName = suffixMatch ? suffixMatch[1].trim() : trimmed;
    const key = NameMappingService.normalizeKey(baseName);

    const mapped = lookup.get(key);
    if (mapped) {
      return mapped;
    }

    // Normalize canonical Title Case if already matching a known CSK player in lowercase/mixed case
    const cskProfile = getCskPlayerProfile(baseName);
    if (cskProfile && lookup.get(NameMappingService.normalizeKey(cskProfile.fullName)) === undefined) {
      // Only upgrade casing if baseName already matches fullName (don't overwrite short form like "S Samson" unless mapped)
      if (baseName.toLowerCase() === cskProfile.fullName.toLowerCase()) {
        return cskProfile.fullName;
      }
    }

    return trimmed;
  }

  /**
   * Resolve a team name cleanly (stripping common scorecard suffixes like "Cricket Team", "XI", "1st Innings").
   */
  public resolveTeamName(rawName: string | null | undefined, teamLookup: Map<string, string>): string {
    if (!rawName || typeof rawName !== 'string') return rawName || '';
    let trimmed = rawName.trim();
    if (!trimmed) return '';

    const direct = teamLookup.get(NameMappingService.normalizeKey(trimmed));
    if (direct) return direct;

    // Strip common noise words
    const stripped = trimmed
      .replace(/\b(?:cricket\s*team|cricket\s*club|1st\s*innings|2nd\s*innings|innings\s*[12]|batting|bowling)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (stripped) {
      const mappedStripped = teamLookup.get(NameMappingService.normalizeKey(stripped));
      if (mappedStripped) return mappedStripped;
    }

    return trimmed;
  }

  /**
   * Replace any mapped names occurring inside dismissal text, results, or milestone strings.
   * Includes canonical target strings sorted longest-first so already-mapped targets (e.g. "Chennai Super Kings")
   * are preserved intact and never doubled across repeated passes.
   */
  public replaceNamesInText(text: string | null | undefined, lookup: Map<string, string>): string {
    if (!text || typeof text !== 'string' || lookup.size === 0) return text || '';

    const replacementOrPreserveMap = new Map<string, string>();
    for (const [sourceKey, targetVal] of lookup.entries()) {
      if (sourceKey) replacementOrPreserveMap.set(sourceKey, targetVal);
      if (targetVal) {
        const normalizedTarget = NameMappingService.normalizeKey(targetVal);
        if (normalizedTarget && !replacementOrPreserveMap.has(normalizedTarget)) {
          replacementOrPreserveMap.set(normalizedTarget, targetVal);
        }
      }
    }

    const sortedKeys = Array.from(replacementOrPreserveMap.keys())
      .filter(Boolean)
      .sort((a, b) => b.length - a.length);

    if (sortedKeys.length === 0) return text;

    const patternParts = sortedKeys.map((key) => {
      const tokens = key.split(' ').map((t) => NameMappingService.escapeRegex(t));
      return tokens.join('\\.?\\s+');
    });

    const combinedRegex = new RegExp(
      `(^|[^A-Za-z0-9])(${patternParts.join('|')})(?![A-Za-z0-9])`,
      'gi'
    );

    return text.replace(combinedRegex, (_fullMatch, prefix: string, matched: string) => {
      const normalized = NameMappingService.normalizeKey(matched);
      return `${prefix}${replacementOrPreserveMap.get(normalized) || matched}`;
    });
  }

  /**
   * Automatically convert all left-side player & team names to real names across a scorecard/save payload.
   */
  public async applyMappingsToPayload(payload: any, userId?: any): Promise<{
    payload: any;
    replacedCount: number;
    replacements: Array<{ from: string; to: string; type?: 'player' | 'team' }>;
  }> {
    if (!payload || typeof payload !== 'object') {
      return { payload, replacedCount: 0, replacements: [] };
    }

    const { playerLookup, teamLookup } = await this.getMergedMappings(userId);
    let replacedCount = 0;
    const replacementSet = new Map<string, { to: string; type: 'player' | 'team' }>();

    const mapPlayerName = (raw: any): any => {
      if (typeof raw !== 'string' || !raw.trim()) return raw;
      const mapped = this.resolveName(raw, playerLookup);
      if (mapped !== raw.trim()) {
        replacedCount++;
        replacementSet.set(`player:${raw.trim()}`, { to: mapped, type: 'player' });
      }
      return mapped;
    };

    const mapTeamName = (raw: any): any => {
      if (typeof raw !== 'string' || !raw.trim()) return raw;
      const mapped = this.resolveTeamName(raw, teamLookup);
      if (mapped !== raw.trim()) {
        replacedCount++;
        replacementSet.set(`team:${raw.trim()}`, { to: mapped, type: 'team' });
      }
      return mapped;
    };

    const mapPlayerText = (raw: any): any => {
      if (typeof raw !== 'string' || !raw.trim()) return raw;
      const mapped = this.replaceNamesInText(raw, playerLookup);
      if (mapped !== raw) {
        replacedCount++;
      }
      return mapped;
    };

    const mapResultText = (raw: any): any => {
      if (typeof raw !== 'string' || !raw.trim()) return raw;
      const withTeams = this.replaceNamesInText(raw, teamLookup);
      const withBoth = this.replaceNamesInText(withTeams, playerLookup);
      if (withBoth !== raw) {
        replacedCount++;
      }
      return withBoth;
    };

    const mapBatter = (b: any) => {
      if (!b || typeof b !== 'object') return b;
      return {
        ...b,
        name: mapPlayerName(b.name),
        bowler: b.bowler ? mapPlayerName(b.bowler) : b.bowler,
        fielder: b.fielder ? mapPlayerName(b.fielder) : b.fielder,
        dismissalText: b.dismissalText ? mapPlayerText(b.dismissalText) : b.dismissalText,
        outStatus: b.outStatus ? mapPlayerText(b.outStatus) : b.outStatus,
      };
    };

    const mapBowler = (bw: any) => {
      if (!bw || typeof bw !== 'object') return bw;
      return {
        ...bw,
        name: mapPlayerName(bw.name),
      };
    };

    const clone: any = { ...payload };

    if (clone.match && typeof clone.match === 'object') {
      clone.match = {
        ...clone.match,
        teams: Array.isArray(clone.match.teams) ? clone.match.teams.map(mapTeamName) : clone.match.teams,
        teamA: clone.match.teamA ? mapTeamName(clone.match.teamA) : clone.match.teamA,
        teamB: clone.match.teamB ? mapTeamName(clone.match.teamB) : clone.match.teamB,
        playerOfMatch: clone.match.playerOfMatch ? mapPlayerName(clone.match.playerOfMatch) : clone.match.playerOfMatch,
        toss: clone.match.toss
          ? {
              ...clone.match.toss,
              winner: clone.match.toss.winner ? mapTeamName(clone.match.toss.winner) : clone.match.toss.winner,
            }
          : clone.match.toss,
        result: clone.match.result
          ? {
              ...clone.match.result,
              winner: clone.match.result.winner ? mapTeamName(clone.match.result.winner) : clone.match.result.winner,
              text: clone.match.result.text ? mapResultText(clone.match.result.text) : clone.match.result.text,
            }
          : clone.match.result,
      };
    }

    if (clone.matchInfo && typeof clone.matchInfo === 'object') {
      clone.matchInfo = {
        ...clone.matchInfo,
        teamA: clone.matchInfo.teamA ? mapTeamName(clone.matchInfo.teamA) : clone.matchInfo.teamA,
        teamB: clone.matchInfo.teamB ? mapTeamName(clone.matchInfo.teamB) : clone.matchInfo.teamB,
        teamName: clone.matchInfo.teamName ? mapTeamName(clone.matchInfo.teamName) : clone.matchInfo.teamName,
        opponentTeam: clone.matchInfo.opponentTeam ? mapTeamName(clone.matchInfo.opponentTeam) : clone.matchInfo.opponentTeam,
        mvp: clone.matchInfo.mvp ? mapPlayerName(clone.matchInfo.mvp) : clone.matchInfo.mvp,
        result: clone.matchInfo.result ? mapResultText(clone.matchInfo.result) : clone.matchInfo.result,
      };
    }

    if (Array.isArray(clone.innings)) {
      clone.innings = clone.innings.map((inn: any) => ({
        ...inn,
        battingTeam: inn.battingTeam ? mapTeamName(inn.battingTeam) : inn.battingTeam,
        bowlingTeam: inn.bowlingTeam ? mapTeamName(inn.bowlingTeam) : inn.bowlingTeam,
        batters: Array.isArray(inn.batters) ? inn.batters.map(mapBatter) : inn.batters,
        bowlers: Array.isArray(inn.bowlers) ? inn.bowlers.map(mapBowler) : inn.bowlers,
        fallOfWickets: Array.isArray(inn.fallOfWickets)
          ? inn.fallOfWickets.map((fow: any) => ({
              ...fow,
              batter: fow.batter ? mapPlayerName(fow.batter) : fow.batter,
            }))
          : inn.fallOfWickets,
        partnerships: Array.isArray(inn.partnerships)
          ? inn.partnerships.map((p: any) => ({
              ...p,
              batter1: p.batter1 ? mapPlayerName(p.batter1) : p.batter1,
              batter2: p.batter2 ? mapPlayerName(p.batter2) : p.batter2,
            }))
          : inn.partnerships,
      }));
    }

    for (const key of ['teamABatting', 'teamBBatting', 'myTeamBatting']) {
      if (Array.isArray(clone[key])) {
        clone[key] = clone[key].map(mapBatter);
      }
    }

    for (const key of ['teamABowling', 'teamBBowling', 'myTeamBowling']) {
      if (Array.isArray(clone[key])) {
        clone[key] = clone[key].map(mapBowler);
      }
    }

    return {
      payload: clone,
      replacedCount,
      replacements: Array.from(replacementSet.entries()).map(([key, val]) => ({
        from: key.replace(/^(?:player|team):/, ''),
        to: val.to,
        type: val.type,
      })),
    };
  }
}

export default NameMappingService;
