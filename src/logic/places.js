// Pakistan: every province / territory → every district → common neighbourhoods.
// Districts without a list still work: the user types their own area ("Other area").
const P = {
  'Punjab': {
    Lahore: ['DHA Phase 1', 'DHA Phase 2', 'DHA Phase 3', 'DHA Phase 4', 'DHA Phase 5', 'DHA Phase 6', 'Gulberg', 'Johar Town', 'Model Town', 'Garden Town', 'Faisal Town', 'Iqbal Town', 'Wapda Town', 'Township', 'Bahria Town', 'Valencia', 'Cantt', 'Shadman', 'Samanabad', 'Allama Iqbal Town'],
    Rawalpindi: ['Bahria Town Phase 7', 'Bahria Town Phase 8', 'DHA Phase 1', 'DHA Phase 2', 'Satellite Town', 'Saddar', 'Westridge', 'Chaklala Scheme III', 'Gulraiz', 'Adiala Road'],
    Faisalabad: ['Peoples Colony', 'Madina Town', 'D Ground', 'Gulberg', 'Susan Road', 'Canal Road', 'Jinnah Colony'],
    Multan: ['Gulgasht Colony', 'Cantt', 'Bosan Road', 'Shah Rukn-e-Alam', 'New Multan', 'DHA Multan'],
    Gujranwala: ['Satellite Town', 'Model Town', 'Peoples Colony', 'DC Colony'],
    Sialkot: ['Cantt', 'Model Town', 'Ugoki', 'Paris Road'],
    Murree: ['Mall Road', 'Bhurban', 'Jhika Gali', 'Patriata'],
    Bahawalpur: ['Model Town A', 'Satellite Town', 'Cantt'],
    Sargodha: ['Satellite Town', 'University Road', 'Cantt'],
    Attock: [], Bahawalnagar: [], Bhakkar: [], Chakwal: [], Chiniot: [], 'Dera Ghazi Khan': [], Gujrat: [], Hafizabad: [], Jhang: [], Jhelum: [],
    Kasur: [], Khanewal: [], Khushab: [], 'Kot Addu': [], Layyah: [], Lodhran: [], 'Mandi Bahauddin': [], Mianwali: [], Muzaffargarh: [], 'Nankana Sahib': [],
    Narowal: [], Okara: [], Pakpattan: [], 'Rahim Yar Khan': [], Rajanpur: [], Sahiwal: [], Sheikhupura: [], Talagang: [], Taunsa: [], 'Toba Tek Singh': [], Vehari: [], Wazirabad: [],
  },
  'Sindh': {
    'Karachi South': ['Clifton', 'DHA Phase 2', 'DHA Phase 5', 'DHA Phase 6', 'DHA Phase 8', 'Saddar', 'Garden'],
    'Karachi East': ['Gulshan-e-Iqbal Block 13', 'Gulshan-e-Iqbal Block 6', 'Gulistan-e-Johar', 'PECHS', 'Bahadurabad', 'Tariq Road', 'Scheme 33'],
    'Karachi Central': ['North Nazimabad', 'Nazimabad', 'Federal B Area', 'Gulberg', 'New Karachi'],
    'Karachi West': ['Orangi Town', 'SITE', 'Baldia Town'],
    Keamari: ['Keamari', 'Manora', 'Mauripur'],
    Korangi: ['Korangi', 'Landhi', 'Shah Faisal Colony', 'Model Colony'],
    Malir: ['Malir Cantt', 'Malir City', 'Bahria Town Karachi', 'Gulshan-e-Hadeed'],
    Hyderabad: ['Latifabad', 'Qasimabad', 'Hirabad', 'Cantt', 'Citizen Colony'],
    Sukkur: ['Military Road', 'Barrage Colony', 'New Sukkur'],
    Badin: [], Dadu: [], Ghotki: [], Jacobabad: [], Jamshoro: [], Kashmore: [], Khairpur: [], Larkana: [], Matiari: [], 'Mirpur Khas': [], 'Naushahro Feroze': [],
    'Qambar Shahdadkot': [], Sanghar: [], 'Shaheed Benazirabad': [], Shikarpur: [], Sujawal: [], 'Tando Allahyar': [], 'Tando Muhammad Khan': [], Tharparkar: [], Thatta: [], Umerkot: [],
  },
  'Khyber Pakhtunkhwa': {
    Peshawar: ['Hayatabad Phase 1', 'Hayatabad Phase 2', 'Hayatabad Phase 3', 'Hayatabad Phase 4', 'Hayatabad Phase 5', 'Hayatabad Phase 6', 'Hayatabad Phase 7', 'University Town', 'Saddar', 'Cantt', 'Gulbahar', 'Tehkal', 'Board', 'Warsak Road', 'Ring Road', 'Regi Lalma', 'DHA Peshawar', 'Gulberg'],
    Abbottabad: ['Jinnahabad', 'Mandian', 'Supply', 'Kakul', 'Nawansher', 'Nathia Gali'],
    Mardan: ['Sheikh Maltoon Town', 'Bagh-e-Iram', 'Cantt'],
    Swat: ['Mingora', 'Saidu Sharif', 'Fizagat', 'Kalam', 'Bahrain', 'Malam Jabba'],
    Nowshera: ['Cantt', 'Pabbi', 'Risalpur'],
    Mansehra: ['City', 'Balakot', 'Shinkiari', 'Naran', 'Kaghan'],
    'Upper Chitral': ['Booni', 'Mastuj'],
    'Lower Chitral': ['Chitral Town', 'Drosh', 'Kalash Valley'],
    'Dera Ismail Khan': ['Cantt', 'City', 'Gomal University Area'],
    Kohat: ['Cantt', 'KDA'],
    Bajaur: [], Bannu: [], Battagram: [], Buner: [], Charsadda: [], Hangu: [], Haripur: [], Karak: [], Khyber: [], 'Kolai-Palas': [], Kurram: [], 'Lakki Marwat': [],
    'Lower Dir': [], 'Lower Kohistan': [], 'Lower South Waziristan': [], Malakand: [], Mohmand: [], 'North Waziristan': [], Orakzai: [], Shangla: [], Swabi: [], Tank: [],
    Torghar: [], 'Upper Dir': [], 'Upper Kohistan': [], 'Upper South Waziristan': [],
  },
  'Balochistan': {
    Quetta: ['Jinnah Town', 'Samungli', 'Satellite Town', 'Shahbaz Town', 'Cantt', 'Model Town'],
    Gwadar: ['New Town', 'Old Town', 'Pishukan'],
    Ziarat: ['Ziarat Town'],
    Awaran: [], Barkhan: [], Chagai: [], Chaman: [], 'Dera Bugti': [], Duki: [], Harnai: [], Hub: [], Jafarabad: [], 'Jhal Magsi': [], Kachhi: [], Kalat: [],
    Kech: [], Kharan: [], Khuzdar: [], 'Killa Abdullah': [], 'Killa Saifullah': [], Kohlu: [], Lasbela: [], Loralai: [], Mastung: [], Musakhel: [], Nasirabad: [],
    Nushki: [], Panjgur: [], Pishin: [], Sherani: [], Sibi: [], Sohbatpur: [], Surab: [], 'Usta Muhammad': [], Washuk: [], Zhob: [],
  },
  'Islamabad Capital Territory': {
    Islamabad: ['E-7', 'E-11', 'F-6', 'F-7', 'F-8', 'F-10', 'F-11', 'G-6', 'G-7', 'G-8', 'G-9', 'G-10', 'G-11', 'G-13', 'G-14', 'H-8', 'I-8', 'I-10', 'B-17', 'DHA Islamabad', 'Bahria Town', 'Bani Gala', 'PWD Housing'],
  },
  'Gilgit-Baltistan': {
    Gilgit: ['Jutial', 'Kashrote', 'Danyore', 'Nomal', 'Sonikot', 'Majini Mohalla'],
    Hunza: ['Karimabad', 'Aliabad', 'Gulmit', 'Passu', 'Sost', 'Altit'],
    Nagar: ['Nagar Khas', 'Ghulmet', 'Minapin'],
    Skardu: ['Satpara', 'Hussainabad', 'Kachura', 'Skardu City', 'Gamba'],
    Shigar: ['Shigar Town'],
    Ghanche: ['Khaplu', 'Machulo'],
    Astore: ['Astore Town', 'Rama', 'Rattu'],
    Ghizer: ['Gahkuch', 'Phander', 'Ishkoman'],
    'Gupis-Yasin': ['Gupis', 'Yasin'],
    Diamer: ['Chilas', 'Babusar', 'Fairy Meadows'],
    Kharmang: [], Roundu: [], Darel: [], Tangir: [],
  },
  'Azad Jammu and Kashmir': {
    Muzaffarabad: ['Chattar', 'Upper Chattar', 'Gojra', 'Old Secretariat', 'Domail'],
    Mirpur: ['Sector F-1', 'Sector F-3', 'Allama Iqbal Road', 'New City'],
    Poonch: ['Rawalakot', 'Banjosa'],
    Neelum: ['Athmuqam', 'Keran', 'Sharda', 'Kel', 'Arang Kel'],
    Bagh: ['Bagh City', 'Dhirkot'],
    Kotli: ['Kotli City'],
    Bhimber: ['Bhimber City', 'Samahni'],
    'Hattian Bala': ['Chakothi', 'Leepa'],
    Haveli: ['Forward Kahuta'],
    Sudhnoti: ['Pallandri'],
  },
};

export const PLACES = P;
export const PROVINCES = Object.keys(P);
export const districtsOf = (prov) => Object.keys(P[prov] || {}).sort((a, b) => a.localeCompare(b));
export const presetAreas = (prov, dist) => (P[prov] && P[prov][dist]) || [];
export const circleName = (area, district) => `${area.trim()}, ${district}`;
