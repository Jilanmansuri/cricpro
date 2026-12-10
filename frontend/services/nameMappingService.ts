import api from './api';

export interface PlayerNameMappingItem {
  _id?: string;
  mappingType?: 'player' | 'team';
  sourceName: string;
  rawSourceName: string;
  targetName: string;
  teamTag: string;
  isDefault: boolean;
  isActive: boolean;
}

export const CSK_DEFAULT_TEAM_NAME = 'Chennai Super Kings';
export const CSK_DEFAULT_MASTER_ID = 'IPL_CSK';

export const CSK_PLAYING_XI_ORDER: string[] = [
  'Sanju Samson',
  'Ruturaj Gaikwad',
  'Ayush Mhatre',
  'Dewald Brevis',
  'Shivam Dube',
  'Jamie Overton',
  'Urvil Patel',
  'Anshul Kamboj',
  'Noor Ahmad',
  'Khaleel Ahmed',
  'Akeal Hosein',
];

export const CSK_DEFAULT_BOWLERS: string[] = [
  'Khaleel Ahmed',
  'Anshul Kamboj',
  'Noor Ahmad',
  'Akeal Hosein',
  'Jamie Overton',
  'Shivam Dube',
];

export const DEFAULT_PLAYER_NAME_MAPPINGS: PlayerNameMappingItem[] = [
  { mappingType: 'player', sourceName: 'm darshan', rawSourceName: 'M Darshan', targetName: 'Sanju Samson', teamTag: 'CSK', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'r gautam', rawSourceName: 'R Gautam', targetName: 'Ruturaj Gaikwad', teamTag: 'CSK', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's khizarb', rawSourceName: 'S Khizarb', targetName: 'Ayush Mhatre', teamTag: 'CSK', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'd bandile', rawSourceName: 'D Bandile', targetName: 'Dewald Brevis', teamTag: 'CSK', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a madhav', rawSourceName: 'A Madhav', targetName: 'Shivam Dube', teamTag: 'CSK', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'j havon', rawSourceName: 'J Havon', targetName: 'Jamie Overton', teamTag: 'CSK', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'r javed', rawSourceName: 'R Javed', targetName: 'Urvil Patel', teamTag: 'CSK', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's carlisle', rawSourceName: 'S Carlisle', targetName: 'Anshul Kamboj', teamTag: 'CSK', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'k aariz', rawSourceName: 'K Aariz', targetName: 'Noor Ahmad', teamTag: 'CSK', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a hervin', rawSourceName: 'A Hervin', targetName: 'Khaleel Ahmed', teamTag: 'CSK', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'k tariqb', rawSourceName: 'K Tariqb', targetName: 'Akeal Hosein', teamTag: 'CSK', isDefault: true, isActive: true },
  // Gujarat Titans (GT) Squad
  { mappingType: 'player', sourceName: 's gufran', rawSourceName: 'S Gufran', targetName: 'Shubman Gill', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'j barlow', rawSourceName: 'J Barlow', targetName: 'Jos Buttler', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's suyashb', rawSourceName: 'S SuyashB', targetName: 'Sai Sudharsan', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 't bristow', rawSourceName: 'T Bristow', targetName: 'Tom Banton', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'w samarb', rawSourceName: 'W SamarB', targetName: 'Washington Sundar', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'j yugb', rawSourceName: 'J YugB', targetName: 'Jayant Yadav', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'y jatin', rawSourceName: 'Y Jatin', targetName: 'Shahrukh Khan', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'n rudrab', rawSourceName: 'N RudraB', targetName: 'Rahul Tewatia', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'n sarvesh', rawSourceName: 'N Sarvesh', targetName: 'Nishant Sindhu', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a kairavb', rawSourceName: 'A KairavB', targetName: 'Arshad Khan', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a kareem', rawSourceName: 'A Kareem', targetName: 'Arshad Khan', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a sanket', rawSourceName: 'A Sanket', targetName: 'Manav Suthar', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'k rethabile', rawSourceName: 'K Rethabile', targetName: 'Kagiso Rabada', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'r khizar', rawSourceName: 'R Khizar', targetName: 'Rashid Khan', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'm shaanb', rawSourceName: 'M ShaanB', targetName: 'Mohammed Siraj', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'p kunal', rawSourceName: 'P Kunal', targetName: 'Prasidh Krishna', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'l whitmore', rawSourceName: 'L Whitmore', targetName: 'Luke Wood', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'i sanketb', rawSourceName: 'I SanketB', targetName: 'Ishant Sharma', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'k sarveshe', rawSourceName: 'K SarveshE', targetName: 'Sai Kishore', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a darshanc', rawSourceName: 'A DarshanC', targetName: 'Ashok Sharma', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a kamalb', rawSourceName: 'A KamalB', targetName: 'Gurnoor Brar', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's rovin', rawSourceName: 'S Rovin', targetName: 'Sherfane Rutherford', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'd faizan', rawSourceName: 'D Faizan', targetName: 'Glenn Phillips', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'z fletcher', rawSourceName: 'Z Fletcher', targetName: 'Jason Holder', teamTag: 'GT', isDefault: true, isActive: true },
  // India Short Names -> Full Names
  { mappingType: 'player', sourceName: 'r sharma', rawSourceName: 'R Sharma', targetName: 'Rohit Sharma', teamTag: 'IND', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'v kohli', rawSourceName: 'V Kohli', targetName: 'Virat Kohli', teamTag: 'IND', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's iyer', rawSourceName: 'S Iyer', targetName: 'Shreyas Iyer', teamTag: 'IND', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 't varma', rawSourceName: 'T Varma', targetName: 'Tilak Varma', teamTag: 'IND', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'm shami', rawSourceName: 'M Shami', targetName: 'Mohammed Shami', teamTag: 'IND', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'r jadeja', rawSourceName: 'R Jadeja', targetName: 'Ravindra Jadeja', teamTag: 'IND', isDefault: true, isActive: true },
  // Mumbai Indians (MI) Squad
  { mappingType: 'player', sourceName: 'r shaand', rawSourceName: 'R ShaanD', targetName: 'Rohit Sharma', teamTag: 'MI', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 't vedant', rawSourceName: 'T Vedant', targetName: 'Tilak Varma', teamTag: 'MI', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's yashitb', rawSourceName: 'S YashitB', targetName: 'Suryakumar Yadav', teamTag: 'MI', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'w jamison', rawSourceName: 'W Jamison', targetName: 'Will Jacks', teamTag: 'MI', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'i kunalb', rawSourceName: 'I KunalB', targetName: 'Ishan Kishan', teamTag: 'MI', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'k suyash', rawSourceName: 'K Suyash', targetName: 'K L Shrijith', teamTag: 'MI', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'd mananb', rawSourceName: 'D MananB', targetName: 'Danish Malewar', teamTag: 'MI', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'h parvez', rawSourceName: 'H Parvez', targetName: 'Hardik Pandya', teamTag: 'MI', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'c bheki', rawSourceName: 'C Bheki', targetName: 'Corbin Bosch', teamTag: 'MI', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'm sarmadd', rawSourceName: 'M SarmadD', targetName: 'Mitchell Santner', teamTag: 'MI', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'd charanb', rawSourceName: 'D CharanB', targetName: 'Deepak Chahar', teamTag: 'MI', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'j burhan', rawSourceName: 'J Burhan', targetName: 'Jasprit Bumrah', teamTag: 'MI', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a ketanb', rawSourceName: 'A KetanB', targetName: 'Ashwani Kumar', teamTag: 'MI', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a gulzar', rawSourceName: 'A Gulzar', targetName: 'Allah Ghazanfar', teamTag: 'MI', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'm raghavc', rawSourceName: 'M RaghavC', targetName: 'Mayank Markande', teamTag: 'MI', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'n daivik', rawSourceName: 'N Daivik', targetName: 'Naman Dhir', teamTag: 'MI', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a amaan', rawSourceName: 'A Amaan', targetName: 'Atharva Ankolekar', teamTag: 'MI', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a kairav', rawSourceName: 'A Kairav', targetName: 'Arjun Tendulkar', teamTag: 'MI', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a sanketf', rawSourceName: 'A SanketF', targetName: 'Ashutosh Sharma', teamTag: 'MI', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'r tejas', rawSourceName: 'R Tejas', targetName: 'Robin Minz', teamTag: 'MI', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'r tariq', rawSourceName: 'R Tariq', targetName: 'Raghu Sharma', teamTag: 'MI', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'r dhruvb', rawSourceName: 'R DhruvB', targetName: 'Rohan Kunnummal', teamTag: 'MI', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'h basit', rawSourceName: 'H Basit', targetName: 'Hrithik Shokeen', teamTag: 'MI', isDefault: true, isActive: true },
  // Lucknow Super Giants (LSG) Squad
  { mappingType: 'player', sourceName: 'n patrice', rawSourceName: 'N Patrice', targetName: 'Nicholas Pooran', teamTag: 'LSG', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'r piyush', rawSourceName: 'R Piyush', targetName: 'Rishabh Pant', teamTag: 'LSG', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'k ritvik', rawSourceName: 'K Ritvik', targetName: 'KL Rahul', teamTag: 'LSG', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'd morrison', rawSourceName: 'D Morrison', targetName: 'David Miller', teamTag: 'LSG', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'm merrick', rawSourceName: 'M Merrick', targetName: 'Mitchell Marsh', teamTag: 'LSG', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'm riaz', rawSourceName: 'M Riaz', targetName: 'Matthew Short', teamTag: 'LSG', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a bhavesh', rawSourceName: 'A Bhavesh', targetName: 'Ayush Badoni', teamTag: 'LSG', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a sarmadc', rawSourceName: 'A SarmadC', targetName: 'Abdul Samad', teamTag: 'LSG', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'h shaanc', rawSourceName: 'H ShaanC', targetName: 'Himmat Singh', teamTag: 'LSG', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a ritvikb', rawSourceName: 'A RitvikB', targetName: 'Akshat Raghuwanshi', teamTag: 'LSG', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's azhar', rawSourceName: 'S Azhar', targetName: 'Shahbaz Ahamad', teamTag: 'LSG', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a khalid', rawSourceName: 'A Khalid', targetName: 'Arshin Kulkarni', teamTag: 'LSG', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'p yusuf', rawSourceName: 'P Yusuf', targetName: 'Prince Yadav', teamTag: 'LSG', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'd samard', rawSourceName: 'D SamarD', targetName: 'Digvesh Rathi', teamTag: 'LSG', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'm yug', rawSourceName: 'M Yug', targetName: 'Mayank Yadav', teamTag: 'LSG', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'r bharat', rawSourceName: 'R Bharat', targetName: 'Ravi Bishnoi', teamTag: 'LSG', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's taimurb', rawSourceName: 'S TaimurB', targetName: 'Shardul Thakur', teamTag: 'LSG', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'm sarveshc', rawSourceName: 'M SarveshC', targetName: 'M. Siddharth', teamTag: 'LSG', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's hamid', rawSourceName: 'S Hamid', targetName: 'Mohsin Khan', teamTag: 'LSG', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'g bhuvan', rawSourceName: 'G Bhuvan', targetName: 'Avesh Khan', teamTag: 'LSG', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'r sarmadg', rawSourceName: 'R SarmadG', targetName: 'Akash Singh', teamTag: 'LSG', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's girish', rawSourceName: 'S Girish', targetName: 'Yuvraj Chaudhary', teamTag: 'LSG', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'p samarg', rawSourceName: 'P SamarG', targetName: 'Prithvi Shaw', teamTag: 'LSG', isDefault: true, isActive: true },
  // Rajasthan Royals (RR) Squad
  { mappingType: 'player', sourceName: 'j archer', rawSourceName: 'J Archer', targetName: 'Jofra Archer', teamTag: 'RR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'w hasitha', rawSourceName: 'W Hasitha', targetName: 'Wanindu Hasaranga', teamTag: 'RR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'l phumlani', rawSourceName: 'L Phumlani', targetName: 'Lhuan-dre Pretorius', teamTag: 'RR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'r rorisang', rawSourceName: 'R Rorisang', targetName: 'Ryan Rickelton', teamTag: 'RR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'l fairchild', rawSourceName: 'L Fairchild', targetName: 'Lockie Ferguson', teamTag: 'RR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a marlow', rawSourceName: 'A Marlow', targetName: 'Adam Milne', teamTag: 'RR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'c charanc', rawSourceName: 'C CharanC', targetName: 'Cooper Connolly', teamTag: 'RR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's devrajb', rawSourceName: 'S DevrajB', targetName: 'Shubham Dubey', teamTag: 'RR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'v kashitb', rawSourceName: 'V KashitB', targetName: 'Vaibhav Sooryavanshi', teamTag: 'RR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'v prithvib', rawSourceName: 'V PrithviB', targetName: 'Vansh Bedi', teamTag: 'RR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's mahirb', rawSourceName: 'S MahirB', targetName: 'Sandeep Sharma', teamTag: 'RR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'y parthd', rawSourceName: 'Y ParthD', targetName: 'Yudhvir Singh', teamTag: 'RR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'h rehanb', rawSourceName: 'H RehanB', targetName: 'Harshit Rana', teamTag: 'RR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'b sanketg', rawSourceName: 'B SanketG', targetName: 'Brijesh Sharma', teamTag: 'RR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'k faris', rawSourceName: 'K Faris', targetName: 'Kumar Kartikeya', teamTag: 'RR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a raghavb', rawSourceName: 'A RaghavB', targetName: 'Anukul Roy', teamTag: 'RR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a sarveshb', rawSourceName: 'A SarveshB', targetName: 'Aman Rao', teamTag: 'RR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's danishc', rawSourceName: 'S DanishC', targetName: 'Nitish Rana', teamTag: 'RR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 't vivaan', rawSourceName: 'T Vivaan', targetName: 'Tanush Kotian', teamTag: 'RR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'h dhruvc', rawSourceName: 'H DhruvC', targetName: 'Harsh Dubey', teamTag: 'RR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'n bokangb', rawSourceName: 'N BokangB', targetName: 'Nandre Burger', teamTag: 'RR', isDefault: true, isActive: true },
  // Sunrisers Hyderabad (SRH) Squad
  { mappingType: 'player', sourceName: 't hawthorne', rawSourceName: 'T Hawthorne', targetName: 'Travis Head', teamTag: 'SRH', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 't bennett', rawSourceName: 'T Bennett', targetName: 'Trent Boult', teamTag: 'SRH', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'j everett', rawSourceName: 'J Everett', targetName: 'Jack Edwards', teamTag: 'SRH', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'b crawford', rawSourceName: 'B Crawford', targetName: 'Brydon Carse', teamTag: 'SRH', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's naman', rawSourceName: 'S Naman', targetName: 'Sunil Narine', teamTag: 'SRH', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'h parthc', rawSourceName: 'H ParthC', targetName: 'Harshal Patel', teamTag: 'SRH', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'j uday', rawSourceName: 'J Uday', targetName: 'Jaydev Unadkat', teamTag: 'SRH', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'r chirag', rawSourceName: 'R Chirag', targetName: 'Rahul Chahar', teamTag: 'SRH', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's mokshb', rawSourceName: 'S MokshB', targetName: 'Shivam Mavi', teamTag: 'SRH', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a vihaan', rawSourceName: 'A Vihaan', targetName: 'Aniket Verma', teamTag: 'SRH', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a ritvikc', rawSourceName: 'A RitvikC', targetName: 'Abhinav Manohar', teamTag: 'SRH', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a pranayd', rawSourceName: 'A PranayD', targetName: 'Angkrish Raghuvanshi', teamTag: 'SRH', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's samar', rawSourceName: 'S Samar', targetName: 'Salil Arora', teamTag: 'SRH', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'r mubashir', rawSourceName: 'R Mubashir', targetName: 'Kumar Kushagra', teamTag: 'SRH', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's ketanc', rawSourceName: 'S KetanC', targetName: 'Simarjeet Singh', teamTag: 'SRH', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'p harit', rawSourceName: 'P Harit', targetName: 'Sakib Hussain', teamTag: 'SRH', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'k yashit', rawSourceName: 'K Yashit', targetName: 'Kartik Tyagi', teamTag: 'SRH', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'm kareemb', rawSourceName: 'M KareemB', targetName: 'Zeeshan Ansari', teamTag: 'SRH', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'm khalidb', rawSourceName: 'M KhalidB', targetName: 'Mukesh Kumar', teamTag: 'SRH', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'r bilal', rawSourceName: 'R Bilal', targetName: 'Raj Angad Bawa', teamTag: 'SRH', isDefault: true, isActive: true },
  // Kolkata Knight Riders (KKR) Squad
  { mappingType: 'player', sourceName: 'p creswell', rawSourceName: 'P Creswell', targetName: 'Pat Cummins', teamTag: 'KKR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'f ainsley', rawSourceName: 'F Ainsley', targetName: 'Finn Allen', teamTag: 'KKR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a nkosi', rawSourceName: 'A Nkosi', targetName: 'Anrich Nortje', teamTag: 'KKR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a rizwan', rawSourceName: 'A Rizwan', targetName: 'Ajinkya Rahane', teamTag: 'KKR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'm prithvi', rawSourceName: 'M Prithvi', targetName: 'Manish Pandey', teamTag: 'KKR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 't daivikc', rawSourceName: 'T DaivikC', targetName: 'Tejasvi Dahiya', teamTag: 'KKR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'v chetan', rawSourceName: 'V Chetan', targetName: 'Varun Chakaravarthy', teamTag: 'KKR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'p shaang', rawSourceName: 'P ShaanG', targetName: 'Prashant Solanki', teamTag: 'KKR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'u mahir', rawSourceName: 'U Mahir', targetName: 'Umran Malik', teamTag: 'KKR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'v ishan', rawSourceName: 'V Ishan', targetName: 'Venkatesh Iyer', teamTag: 'KKR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'm moksh', rawSourceName: 'M Moksh', targetName: 'Mohit Sharma', teamTag: 'KKR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's rizwanb', rawSourceName: 'S RizwanB', targetName: 'Sarthak Ranjan', teamTag: 'KKR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'v shaane', rawSourceName: 'V ShaanE', targetName: 'Vijay Shankar', teamTag: 'KKR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'p vineet', rawSourceName: 'P Vineet', targetName: 'Rinku Singh', teamTag: 'KKR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a naeem', rawSourceName: 'A Naeem', targetName: 'Auqib Nabi', teamTag: 'KKR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'd kairavc', rawSourceName: 'D KairavC', targetName: 'Daksh Kamra', teamTag: 'KKR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'n tejasb', rawSourceName: 'N TejasB', targetName: 'Naman Tiwari', teamTag: 'KKR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'r phaedon', rawSourceName: 'R Phaedon', targetName: 'Rovman Powell', teamTag: 'KKR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a sarveshf', rawSourceName: 'A SarveshF', targetName: 'Ramandeep Singh', teamTag: 'KKR', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'v kashifb', rawSourceName: 'V KashifB', targetName: 'Luvnith Sisodia', teamTag: 'KKR', isDefault: true, isActive: true },
  // Punjab Kings (PBKS) Squad
  { mappingType: 'player', sourceName: 'q dhruv', rawSourceName: 'Q Dhruv', targetName: 'Quinton de Kock', teamTag: 'PBKS', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'm owais', rawSourceName: 'M Owais', targetName: 'Mitchell Owen', teamTag: 'PBKS', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'm somerton', rawSourceName: 'M Somerton', targetName: 'Marcus Stoinis', teamTag: 'PBKS', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'k joplin', rawSourceName: 'K Joplin', targetName: 'Kyle Jamieson', teamTag: 'PBKS', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'k mandla', rawSourceName: 'K Mandla', targetName: 'Kwena Maphaka', teamTag: 'PBKS', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'y chiragb', rawSourceName: 'Y ChiragB', targetName: 'Yuzvendra Chahal', teamTag: 'PBKS', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'h pranayb', rawSourceName: 'H PranayB', targetName: 'Harnoor Pannu', teamTag: 'PBKS', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'p azeem', rawSourceName: 'P Azeem', targetName: 'Priyansh Arya', teamTag: 'PBKS', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'p arhaan', rawSourceName: 'P Arhaan', targetName: 'Pyla Avinash', teamTag: 'PBKS', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's samare', rawSourceName: 'S SamarE', targetName: 'Shashank Singh', teamTag: 'PBKS', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a suyashd', rawSourceName: 'A SuyashD', targetName: 'Arshdeep Singh', teamTag: 'PBKS', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'p darshanb', rawSourceName: 'P DarshanB', targetName: 'Pravin Dubey', teamTag: 'PBKS', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'm kabir', rawSourceName: 'M Kabir', targetName: 'Musheer Khan', teamTag: 'PBKS', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'm yusufb', rawSourceName: 'M YusufB', targetName: 'Mangesh Yadav', teamTag: 'PBKS', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'm sarmadb', rawSourceName: 'M SarmadB', targetName: 'Mayank Dagar', teamTag: 'PBKS', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'v kabirb', rawSourceName: 'V KabirB', targetName: 'Vijaykumar Vyshak', teamTag: 'PBKS', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's kiaan', rawSourceName: 'S Kiaan', targetName: 'Suyash Sharma', teamTag: 'PBKS', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's devraj', rawSourceName: 'S Devraj', targetName: 'Suryansh Shedge', teamTag: 'PBKS', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's sarveshd', rawSourceName: 'S SarveshD', targetName: 'Swapnil Singh', teamTag: 'PBKS', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'v vivaanb', rawSourceName: 'V VivaanB', targetName: 'Vishnu Vinod', teamTag: 'PBKS', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's kamal', rawSourceName: 'S Kamal', targetName: 'Sameer Rizvi', teamTag: 'PBKS', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's shaanf', rawSourceName: 'S ShaanF', targetName: 'Prabhsimran Singh', teamTag: 'PBKS', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'b devrajc', rawSourceName: 'B DevrajC', targetName: 'Ben Dwarshuis', teamTag: 'PBKS', isDefault: true, isActive: true },
  // Royal Challengers Bengaluru (RCB) Squad
  { mappingType: 'player', sourceName: 't stanhope', rawSourceName: 'T Stanhope', targetName: 'Tim Seifert', teamTag: 'RCB', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'j carrington', rawSourceName: 'J Carrington', targetName: 'Jordan Cox', teamTag: 'RCB', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 't dalton', rawSourceName: 'T Dalton', targetName: 'Tim David', teamTag: 'RCB', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'l nhlanhla', rawSourceName: 'L Nhlanhla', targetName: 'Lungi Ngidi', teamTag: 'RCB', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'j hargreaves', rawSourceName: 'J Hargreaves', targetName: 'Josh Hazlewood', teamTag: 'RCB', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'j drayton', rawSourceName: 'J Drayton', targetName: 'Jacob Duffy', teamTag: 'RCB', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'c granger', rawSourceName: 'C Granger', targetName: 'Cameron Green', teamTag: 'RCB', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'd parvezb', rawSourceName: 'D ParvezB', targetName: 'Devdutt Padikkal', teamTag: 'RCB', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'v omkar', rawSourceName: 'V Omkar', targetName: 'Vicky Ostwal', teamTag: 'RCB', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'b kiaanb', rawSourceName: 'B KiaanB', targetName: 'Bhuvneshwar Kumar', teamTag: 'RCB', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'k pranayc', rawSourceName: 'K PranayC', targetName: 'Krunal Pandya', teamTag: 'RCB', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'y sankete', rawSourceName: 'Y SanketE', targetName: 'Yash Dayal', teamTag: 'RCB', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 't danishb', rawSourceName: 'T DanishB', targetName: 'Tushar Deshpande', teamTag: 'RCB', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a danish', rawSourceName: 'A Danish', targetName: 'Akash Deep', teamTag: 'RCB', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'm sanketc', rawSourceName: 'M SanketC', targetName: 'Rasikh Salam', teamTag: 'RCB', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'm ketan', rawSourceName: 'M Ketan', targetName: 'Kanishk Chouhan', teamTag: 'RCB', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's irfan', rawSourceName: 'S Irfan', targetName: 'Shreyas Iyer', teamTag: 'RCB', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's raghav', rawSourceName: 'S Raghav', targetName: 'Swastik Chikara', teamTag: 'RCB', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'r parthb', rawSourceName: 'R ParthB', targetName: 'Rajat Patidar', teamTag: 'RCB', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's rehanc', rawSourceName: 'S RehanC', targetName: 'Vihaan Malhotra', teamTag: 'RCB', isDefault: true, isActive: true },
  // Delhi Capitals (DC) Squad
  { mappingType: 'player', sourceName: 'm sinclair', rawSourceName: 'M Sinclair', targetName: 'Mitchell Starc', teamTag: 'DC', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'b dawkins', rawSourceName: 'B Dawkins', targetName: 'Ben Duckett', teamTag: 'DC', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'p nipun', rawSourceName: 'P Nipun', targetName: 'Pathum Nissanka', teamTag: 'DC', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'm bokang', rawSourceName: 'M Bokang', targetName: 'Matthew Breetzke', teamTag: 'DC', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'n thisara', rawSourceName: 'N Thisara', targetName: 'Nuwan Thushara', teamTag: 'DC', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'x brierley', rawSourceName: 'X Brierley', targetName: 'Xavier Bartlett', teamTag: 'DC', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'e muzammil', rawSourceName: 'E Muzammil', targetName: 'Eshan Malinga', teamTag: 'DC', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'm sedgewick', rawSourceName: 'M Sedgewick', targetName: 'Jacob Bethell', teamTag: 'DC', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'n rehan', rawSourceName: 'N Rehan', targetName: 'Nitish Rana', teamTag: 'DC', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'k nakul', rawSourceName: 'K Nakul', targetName: 'Karun Nair', teamTag: 'DC', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a rudra', rawSourceName: 'A Rudra', targetName: 'Abhishek Porel', teamTag: 'DC', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a parth', rawSourceName: 'A Parth', targetName: 'Axar Patel', teamTag: 'DC', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a manan', rawSourceName: 'A Manan', targetName: 'Ajay Mandal', teamTag: 'DC', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'm tanay', rawSourceName: 'M Tanay', targetName: 'Madhav Tiwari', teamTag: 'DC', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 't navid', rawSourceName: 'T Navid', targetName: 'T Natarajan', teamTag: 'DC', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'y tanayb', rawSourceName: 'Y TanayB', targetName: 'Yash Thakur', teamTag: 'DC', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a suyashe', rawSourceName: 'A SuyashE', targetName: 'Abhinandan Singh', teamTag: 'DC', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'k chiragc', rawSourceName: 'K ChiragC', targetName: 'Kuldeep Yadav', teamTag: 'DC', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's sarmadf', rawSourceName: 'S SarmadF', targetName: 'Vipraj Nigam', teamTag: 'DC', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'o tanayc', rawSourceName: 'O TanayC', targetName: 'Darshan Nalkande', teamTag: 'DC', isDefault: true, isActive: true },
];

export const DEFAULT_TEAM_NAME_MAPPINGS: PlayerNameMappingItem[] = [
  // Chennai Super Kings
  { mappingType: 'team', sourceName: 'chennai', rawSourceName: 'Chennai', targetName: 'Chennai Super Kings', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'csk', rawSourceName: 'CSK', targetName: 'Chennai Super Kings', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'che', rawSourceName: 'CHE', targetName: 'Chennai Super Kings', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'chennai lions', rawSourceName: 'Chennai Lions', targetName: 'Chennai Super Kings', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'chennai kings', rawSourceName: 'Chennai Kings', targetName: 'Chennai Super Kings', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'chennai warriors', rawSourceName: 'Chennai Warriors', targetName: 'Chennai Super Kings', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'chepauk', rawSourceName: 'Chepauk', targetName: 'Chennai Super Kings', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'super kings', rawSourceName: 'Super Kings', targetName: 'Chennai Super Kings', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'madras', rawSourceName: 'Madras', targetName: 'Chennai Super Kings', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'madras lions', rawSourceName: 'Madras Lions', targetName: 'Chennai Super Kings', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'mds', rawSourceName: 'MDS', targetName: 'Chennai Super Kings', teamTag: 'WCC2', isDefault: true, isActive: true },
  // Mumbai Indians
  { mappingType: 'team', sourceName: 'mumbai', rawSourceName: 'Mumbai', targetName: 'Mumbai Indians', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'mi', rawSourceName: 'MI', targetName: 'Mumbai Indians', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'mum', rawSourceName: 'MUM', targetName: 'Mumbai Indians', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'mumbai champs', rawSourceName: 'Mumbai Champs', targetName: 'Mumbai Indians', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'mumbai warriors', rawSourceName: 'Mumbai Warriors', targetName: 'Mumbai Indians', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'mumbai titans', rawSourceName: 'Mumbai Titans', targetName: 'Mumbai Indians', teamTag: 'WCC2', isDefault: true, isActive: true },
  // Royal Challengers Bengaluru
  { mappingType: 'team', sourceName: 'bangalore', rawSourceName: 'Bangalore', targetName: 'Royal Challengers Bengaluru', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'bengaluru', rawSourceName: 'Bengaluru', targetName: 'Royal Challengers Bengaluru', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'rcb', rawSourceName: 'RCB', targetName: 'Royal Challengers Bengaluru', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'blr', rawSourceName: 'BLR', targetName: 'Royal Challengers Bengaluru', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'royal challengers bangalore', rawSourceName: 'Royal Challengers Bangalore', targetName: 'Royal Challengers Bengaluru', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'bangalore challengers', rawSourceName: 'Bangalore Challengers', targetName: 'Royal Challengers Bengaluru', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'bangalore blasters', rawSourceName: 'Bangalore Blasters', targetName: 'Royal Challengers Bengaluru', teamTag: 'WCC2', isDefault: true, isActive: true },
  // Kolkata Knight Riders
  { mappingType: 'team', sourceName: 'kolkata', rawSourceName: 'Kolkata', targetName: 'Kolkata Knight Riders', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'kkr', rawSourceName: 'KKR', targetName: 'Kolkata Knight Riders', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'kol', rawSourceName: 'KOL', targetName: 'Kolkata Knight Riders', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'kolkata knights', rawSourceName: 'Kolkata Knights', targetName: 'Kolkata Knight Riders', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'kolkata riders', rawSourceName: 'Kolkata Riders', targetName: 'Kolkata Knight Riders', teamTag: 'WCC2', isDefault: true, isActive: true },
  // Delhi Capitals
  { mappingType: 'team', sourceName: 'delhi', rawSourceName: 'Delhi', targetName: 'Delhi Capitals', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'dc', rawSourceName: 'DC', targetName: 'Delhi Capitals', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'del', rawSourceName: 'DEL', targetName: 'Delhi Capitals', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'dd', rawSourceName: 'DD', targetName: 'Delhi Capitals', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'delhi daredevils', rawSourceName: 'Delhi Daredevils', targetName: 'Delhi Capitals', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'delhi devils', rawSourceName: 'Delhi Devils', targetName: 'Delhi Capitals', teamTag: 'WCC2', isDefault: true, isActive: true },
  // Sunrisers Hyderabad
  { mappingType: 'team', sourceName: 'hyderabad', rawSourceName: 'Hyderabad', targetName: 'Sunrisers Hyderabad', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'srh', rawSourceName: 'SRH', targetName: 'Sunrisers Hyderabad', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'hyd', rawSourceName: 'HYD', targetName: 'Sunrisers Hyderabad', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'hyderabad eagles', rawSourceName: 'Hyderabad Eagles', targetName: 'Sunrisers Hyderabad', teamTag: 'WCC2', isDefault: true, isActive: true },
  // Rajasthan Royals
  { mappingType: 'team', sourceName: 'rajasthan', rawSourceName: 'Rajasthan', targetName: 'Rajasthan Royals', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'rr', rawSourceName: 'RR', targetName: 'Rajasthan Royals', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'raj', rawSourceName: 'RAJ', targetName: 'Rajasthan Royals', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'jaipur', rawSourceName: 'Jaipur', targetName: 'Rajasthan Royals', teamTag: 'WCC2', isDefault: true, isActive: true },
  // Punjab Kings
  { mappingType: 'team', sourceName: 'punjab', rawSourceName: 'Punjab', targetName: 'Punjab Kings', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'pbks', rawSourceName: 'PBKS', targetName: 'Punjab Kings', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'kxip', rawSourceName: 'KXIP', targetName: 'Punjab Kings', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'pun', rawSourceName: 'PUN', targetName: 'Punjab Kings', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'kings xi punjab', rawSourceName: 'Kings XI Punjab', targetName: 'Punjab Kings', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'punjab lions', rawSourceName: 'Punjab Lions', targetName: 'Punjab Kings', teamTag: 'WCC2', isDefault: true, isActive: true },
  // Gujarat Titans
  { mappingType: 'team', sourceName: 'gujarat', rawSourceName: 'Gujarat', targetName: 'Gujarat Titans', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'gt', rawSourceName: 'GT', targetName: 'Gujarat Titans', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'guj', rawSourceName: 'GUJ', targetName: 'Gujarat Titans', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'gujarat giants', rawSourceName: 'Gujarat Giants', targetName: 'Gujarat Titans', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'gujarat lions', rawSourceName: 'Gujarat Lions', targetName: 'Gujarat Titans', teamTag: 'WCC2', isDefault: true, isActive: true },
  // Lucknow Super Giants
  { mappingType: 'team', sourceName: 'lucknow', rawSourceName: 'Lucknow', targetName: 'Lucknow Super Giants', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'lsg', rawSourceName: 'LSG', targetName: 'Lucknow Super Giants', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'lck', rawSourceName: 'LCK', targetName: 'Lucknow Super Giants', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'lucknow giants', rawSourceName: 'Lucknow Giants', targetName: 'Lucknow Super Giants', teamTag: 'WCC2', isDefault: true, isActive: true },
];

export const ALL_DEFAULT_MAPPINGS: PlayerNameMappingItem[] = [
  ...DEFAULT_PLAYER_NAME_MAPPINGS,
  ...DEFAULT_TEAM_NAME_MAPPINGS,
];

export const normalizePlayerKey = (raw: string): string => {
  if (!raw || typeof raw !== 'string') return '';
  return raw.trim().replace(/[.\-_]/g, ' ').replace(/\s+/g, ' ').toLowerCase();
};

export const buildMappingLookup = (
  mappings: PlayerNameMappingItem[] = DEFAULT_PLAYER_NAME_MAPPINGS
): Map<string, string> => {
  const lookup = new Map<string, string>();
  for (const def of DEFAULT_PLAYER_NAME_MAPPINGS) {
    lookup.set(normalizePlayerKey(def.rawSourceName), def.targetName);
  }
  for (const item of mappings) {
    if (item.mappingType === 'team') continue;
    const key = normalizePlayerKey(item.sourceName || item.rawSourceName);
    if (!key) continue;
    if (item.isActive === false) {
      lookup.delete(key);
    } else {
      lookup.set(key, item.targetName);
    }
  }
  return lookup;
};

export const buildTeamMappingLookup = (
  mappings: PlayerNameMappingItem[] = DEFAULT_TEAM_NAME_MAPPINGS
): Map<string, string> => {
  const lookup = new Map<string, string>();
  for (const def of DEFAULT_TEAM_NAME_MAPPINGS) {
    lookup.set(normalizePlayerKey(def.rawSourceName), def.targetName);
  }
  for (const item of mappings) {
    if (item.mappingType !== 'team') continue;
    const key = normalizePlayerKey(item.sourceName || item.rawSourceName);
    if (!key) continue;
    if (item.isActive === false) {
      lookup.delete(key);
    } else {
      lookup.set(key, item.targetName);
    }
  }
  return lookup;
};

export const resolveMappedPlayerName = (
  rawName: string,
  lookup: Map<string, string>
): string => {
  if (!rawName || typeof rawName !== 'string') return rawName || '';
  const trimmed = rawName.trim();
  if (!trimmed) return '';
  if (trimmed.includes('/')) {
    return trimmed
      .split('/')
      .map((part) => resolveMappedPlayerName(part.trim(), lookup))
      .filter(Boolean)
      .join(' / ');
  }
  const suffixMatch = trimmed.match(/^(.*?)(\s*\((?:c|wk|vc|c\s*&\s*wk)\))$/i);
  const baseName = suffixMatch ? suffixMatch[1].trim() : trimmed;
  const key = normalizePlayerKey(baseName);
  const mapped = lookup.get(key);
  if (mapped) return mapped;
  const canonicalMatch = CSK_PLAYING_XI_ORDER.find((n) => n.toLowerCase() === baseName.toLowerCase());
  return canonicalMatch || trimmed;
};

export const resolveMappedTeamName = (
  rawName: string,
  teamLookup: Map<string, string>
): string => {
  if (!rawName || typeof rawName !== 'string') return rawName || '';
  const trimmed = rawName.trim();
  if (!trimmed) return '';
  const direct = teamLookup.get(normalizePlayerKey(trimmed));
  if (direct) return direct;
  const stripped = trimmed
    .replace(/\b(?:cricket\s*team|cricket\s*club|1st\s*innings|2nd\s*innings|innings\s*[12]|batting|bowling)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (stripped) {
    const mapped = teamLookup.get(normalizePlayerKey(stripped));
    if (mapped) return mapped;
  }
  return trimmed;
};

export const replaceMappedNamesInText = (
  text: string,
  lookup: Map<string, string>
): string => {
  if (!text || typeof text !== 'string' || lookup.size === 0) return text || '';

  const replacementOrPreserveMap = new Map<string, string>();
  for (const [sourceKey, targetVal] of lookup.entries()) {
    if (sourceKey) replacementOrPreserveMap.set(sourceKey, targetVal);
    if (targetVal) {
      const normalizedTarget = normalizePlayerKey(targetVal);
      if (normalizedTarget && !replacementOrPreserveMap.has(normalizedTarget)) {
        replacementOrPreserveMap.set(normalizedTarget, targetVal);
      }
    }
  }

  const sorted = Array.from(replacementOrPreserveMap.keys())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  if (sorted.length === 0) return text;

  const patternParts = sorted.map((key) => {
    const tokens = key.split(' ').map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return tokens.join('\\.?\\s+');
  });

  const combinedRegex = new RegExp(
    `(^|[^A-Za-z0-9])(${patternParts.join('|')})(?![A-Za-z0-9])`,
    'gi'
  );

  return text.replace(combinedRegex, (_fullMatch, prefix: string, matched: string) => {
    const normalized = normalizePlayerKey(matched);
    return `${prefix}${replacementOrPreserveMap.get(normalized) || matched}`;
  });
};

export const fetchNameMappings = async (): Promise<PlayerNameMappingItem[]> => {
  try {
    const res = await api.get('/players/name-mappings');
    if (res.data?.success && Array.isArray(res.data.data)) {
      return res.data.data;
    }
  } catch (err) {
    console.warn('Could not fetch remote name mappings, using built-in defaults:', err);
  }
  return ALL_DEFAULT_MAPPINGS;
};

export const upsertNameMapping = async (
  sourceName: string,
  targetName: string,
  teamTag = 'Custom',
  mappingType: 'player' | 'team' = 'player'
): Promise<any> => {
  const res = await api.post('/players/name-mappings', {
    mappingType,
    sourceName,
    targetName,
    teamTag,
  });
  return res.data;
};

export const deleteNameMapping = async (id: string): Promise<any> => {
  const res = await api.delete(`/players/name-mappings/${id}`);
  return res.data;
};

export const KNOWN_FULL_NAMES: Record<string, string> = {
  'a sharma': 'Abhishek Sharma',
  's samson': 'Sanju Samson',
  's gill': 'Shubman Gill',
  's yadav': 'Suryakumar Yadav',
  'r gaikwad': 'Ruturaj Gaikwad',
  'h pandya': 'Hardik Pandya',
  'a patel': 'Axar Patel',
  'arshdeep': 'Arshdeep Singh',
  'j bumrah': 'Jasprit Bumrah',
  'm siraj': 'Mohammed Siraj',
  'y kuldeep': 'Kuldeep Yadav',
  'k yadav': 'Kuldeep Yadav',
  'r pant': 'Rishabh Pant',
  'v kohli': 'Virat Kohli',
  'rohit': 'Rohit Sharma',
  'r sharma': 'Rohit Sharma',
  'y jaiswal': 'Yashasvi Jaiswal',
  's dube': 'Shivam Dube',
  'k rahul': 'KL Rahul',
  'kl rahul': 'KL Rahul',
  'r jadeja': 'Ravindra Jadeja',
  'k pandya': 'Krunal Pandya',
  'r ashwin': 'Ravichandran Ashwin',
  'kuldeep': 'Kuldeep Yadav',
  'y chahal': 'Yuzvendra Chahal',
  'm shami': 'Mohammed Shami',
  'b kumar': 'Bhuvneshwar Kumar',
  'd chahar': 'Deepak Chahar',
  'r rinku': 'Rinku Singh',
  'rinku': 'Rinku Singh',
  's iyer': 'Shreyas Iyer',
  'v iyer': 'Venkatesh Iyer',
  't varma': 'Tilak Varma',
  'w sundar': 'Washington Sundar',
  'q de kock': 'Quinton de Kock',
  'h klaasen': 'Heinrich Klaasen',
  'd miller': 'David Miller',
  'k rabada': 'Kagiso Rabada',
  'a nortje': 'Anrich Nortje',
  't stubbs': 'Tristan Stubbs',
  'm jansen': 'Marco Jansen',
  'g coetzee': 'Gerald Coetzee',
  't bavuma': 'Temba Bavuma',
  'a markram': 'Aiden Markram',
  'k maharaj': 'Keshav Maharaj',
  'l ngidi': 'Lungi Ngidi',
  'd brevis': 'Dewald Brevis',
  'n ahmad': 'Noor Ahmad',
  'k ahmed': 'Khaleel Ahmed',
  'j overton': 'Jamie Overton',
  'u patel': 'Urvil Patel',
  'a kamboj': 'Anshul Kamboj',
  'a mhatre': 'Ayush Mhatre',
  'a hosein': 'Akeal Hosein',
  'j buttler': 'Jos Buttler',
  's sudharsan': 'Sai Sudharsan',
  'r khan': 'Rashid Khan',
  'p krishna': 'Prasidh Krishna',
  'i sharma': 'Ishant Sharma',
  'l wood': 'Luke Wood',
  't banton': 'Tom Banton',
  'j yadav': 'Jayant Yadav',
  'r tewatia': 'Rahul Tewatia',
  's kishore': 'Sai Kishore',
  'n sindhu': 'Nishant Sindhu',
  'm suthar': 'Manav Suthar',
  's rutherford': 'Sherfane Rutherford',
  'g phillips': 'Glenn Phillips',
  'j holder': 'Jason Holder',
};

export const getDisplayPlayerName = (player: { name?: string; fullName?: string } | string | null | undefined): string => {
  if (!player) return 'Player';
  if (typeof player === 'string') {
    const key = player.trim().toLowerCase();
    return KNOWN_FULL_NAMES[key] || player;
  }
  if (player.fullName && typeof player.fullName === 'string' && player.fullName.trim().length > 0) {
    return player.fullName.trim();
  }
  const rawName = (player.name || '').trim();
  const key = rawName.toLowerCase();
  if (KNOWN_FULL_NAMES[key]) return KNOWN_FULL_NAMES[key];
  return rawName || 'Player';
};

export const applyMappingsToExistingPlayers = async (): Promise<any> => {
  const res = await api.post('/players/name-mappings/apply-existing');
  return res.data;
};
