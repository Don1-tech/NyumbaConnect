(function (root) {
  const countyData = [
    { code: '001', name: 'Mombasa', aliases: [], subCounties: ['Changamwe', 'Jomvu', 'Kisauni', 'Likoni', 'Mvita', 'Nyali'] },
    { code: '002', name: 'Kwale', aliases: [], subCounties: ['Kinango', 'Lunga Lunga', 'Matuga', 'Msambweni', 'Samburu (Kwale)'] },
    { code: '003', name: 'Kilifi', aliases: [], subCounties: ['Ganze', 'Kaloleni', 'Kilifi North', 'Kilifi South', 'Magarini', 'Malindi', 'Rabai'] },
    { code: '004', name: 'Tana River', aliases: [], subCounties: ['Bura', 'Galole', 'Garsen'] },
    { code: '005', name: 'Lamu', aliases: [], subCounties: ['Lamu East', 'Lamu West'] },
    { code: '006', name: 'Taita–Taveta', aliases: ['Taita-Taveta', 'Taita Taveta'], subCounties: ['Mwatate', 'Taveta', 'Voi', 'Wundanyi'] },
    { code: '007', name: 'Garissa', aliases: [], subCounties: ['Balambala', 'Dadaab', 'Fafi', 'Garissa Township (Dujis)', 'Hulugho', 'Ijara', 'Lagdera'] },
    { code: '008', name: 'Wajir', aliases: [], subCounties: ['Buna', 'Eldas', 'Habaswein', 'Tarbaj', 'Wajir East', 'Wajir North', 'Wajir South', 'Wajir West'] },
    { code: '009', name: 'Mandera', aliases: [], subCounties: ['Banissa', 'Kutulo', 'Lafey', 'Mandera East', 'Mandera North', 'Mandera South', 'Mandera West'] },
    { code: '010', name: 'Marsabit', aliases: [], subCounties: ['Laisamis', 'Loiyangalani', 'Marsabit Central (Saku)', 'Moyale', 'North Horr', 'Sololo'] },
    { code: '011', name: 'Isiolo', aliases: [], subCounties: ['Garbatulla', 'Isiolo', 'Merti'] },
    { code: '012', name: 'Meru', aliases: [], subCounties: ['Buuri East', 'Buuri West', 'Igembe Central', 'Igembe North', 'Igembe South', 'Imenti Central', 'Imenti North', 'Imenti South', 'Tigania Central', 'Tigania East', 'Tigania West'] },
    { code: '013', name: 'Tharaka–Nithi', aliases: ['Tharaka-Nithi', 'Tharaka Nithi'], subCounties: ["Chuka (Meru South)", "Igambang'ombe", 'Maara', 'Tharaka North', 'Tharaka South'] },
    { code: '014', name: 'Embu', aliases: [], subCounties: ['Manyatta (Embu North)', 'Mbeere North', 'Mbeere South', 'Runyenjes (Embu East)'] },
    { code: '015', name: 'Kitui', aliases: [], subCounties: ['Ikutha', 'Katulani', 'Kisasi', 'Kitui Central', 'Kitui East', 'Kitui Rural', 'Kitui South', 'Kitui West', 'Kyuso', 'Lower Yatta', 'Matinyani', 'Migwani', 'Mumoni', 'Mutitu', 'Mutitu North', 'Mwingi Central', 'Mwingi North', 'Mwingi West', 'Nzambani', 'Thagicu', 'Tseikuru'] },
    { code: '016', name: 'Machakos', aliases: [], subCounties: ['Athi River (Mavoko)', 'Kalama', 'Kangundo', 'Kathiani', 'Machakos Central', 'Masinga', 'Matungulu', 'Mwala', 'Yatta'] },
    { code: '017', name: 'Makueni', aliases: [], subCounties: ['Kaiti', 'Kathonzweni', 'Kibwezi East', 'Kibwezi West', 'Kilome', 'Makindu', 'Makueni', 'Mbooni East', 'Mbooni West', 'Mukaa', 'Nzaui'] },
    { code: '018', name: 'Nyandarua', aliases: [], subCounties: ['Kinangop', 'Kipipiri', 'Mirangine', 'Ndaragwa', 'Nyandarua Central', 'Nyandarua North', 'Nyandarua South', 'Nyandarua West', 'Ol Joro Orok', 'Ol Kalou'] },
    { code: '019', name: 'Nyeri', aliases: [], subCounties: ['Kieni East', 'Kieni West', 'Mathira East', 'Mathira West', 'Mukurweini', 'Nyeri Central', 'Nyeri South (Othaya)', 'Tetu'] },
    { code: '020', name: 'Kirinyaga', aliases: [], subCounties: ['Kirinyaga Central', 'Kirinyaga East (Gichugu)', 'Kirinyaga West (Ndia)', 'Mwea East', 'Mwea West'] },
    { code: '021', name: "Murang'a", aliases: ['Murang’a'], subCounties: ['Gatanga', 'Ithanga/Kakuzi', 'Kahuro', 'Kandara', 'Kangema', 'Kigumo', 'Kiharu', 'Mathioya', "Murang'a South (Maragua)"] },
    { code: '022', name: 'Kiambu', aliases: [], subCounties: ['Gatundu North', 'Gatundu South', 'Githunguri', 'Juja', 'Kabete', 'Kiambaa', 'Kiambu', 'Kikuyu', 'Lari', 'Limuru', 'Ruiru', 'Thika East', 'Thika West'] },
    { code: '023', name: 'Turkana', aliases: [], subCounties: ['Kibish', 'Loima', 'Turkana Central', 'Turkana East', 'Turkana North', 'Turkana South', 'Turkana West'] },
    { code: '024', name: 'West Pokot', aliases: [], subCounties: ['Kipkomo', 'Pokot Central', 'Pokot North', 'Pokot South', 'West Pokot'] },
    { code: '025', name: 'Samburu', aliases: [], subCounties: ['Samburu Central', 'Samburu East', 'Samburu North'] },
    { code: '026', name: 'Trans Nzoia', aliases: [], subCounties: ['Cherangany', 'Endebess', 'Kiminini', 'Kwanza', 'Saboti'] },
    { code: '027', name: 'Uasin Gishu', aliases: [], subCounties: ['Ainabkoi', 'Kapseret', 'Kesses', 'Moiben', 'Soy', 'Turbo'] },
    { code: '028', name: 'Elgeyo–Marakwet', aliases: ['Elgeyo-Marakwet', 'Elgeyo Marakwet'], subCounties: ['Keiyo North', 'Keiyo South', 'Marakwet East', 'Marakwet West'] },
    { code: '029', name: 'Nandi', aliases: [], subCounties: ['Aldai', 'Chesumei', 'Emgwen', 'Mosop', 'Nandi Hills', 'Tinderet'] },
    { code: '030', name: 'Baringo', aliases: [], subCounties: ['Baringo Central', 'Baringo North', 'Baringo South', 'Eldama Ravine', 'Mogotio', 'Tiaty East', 'Tiaty West'] },
    { code: '031', name: 'Laikipia', aliases: [], subCounties: ['Laikipia Central', 'Laikipia East', 'Laikipia North', 'Laikipia West', 'Nyahururu'] },
    { code: '032', name: 'Nakuru', aliases: [], subCounties: ['Bahati', 'Gilgil', 'Kuresoi North', 'Kuresoi South', 'Molo', 'Naivasha', 'Nakuru East', 'Nakuru West', 'Njoro', 'Rongai', 'Subukia'] },
    { code: '033', name: 'Narok', aliases: [], subCounties: ['Narok East', 'Narok North', 'Narok South', 'Narok West', 'Transmara East', 'Transmara West'] },
    { code: '034', name: 'Kajiado', aliases: [], subCounties: ['Isinya', 'Kajiado Central', 'Kajiado East', 'Kajiado North', 'Kajiado South (Loitokitok)', 'Kajiado West', 'Mashuuru'] },
    { code: '035', name: 'Kericho', aliases: [], subCounties: ['Ainamoi (Kericho East)', 'Belgut (Kericho West)', 'Bureti', 'Kipkelion East', 'Kipkelion West', 'Soin/Sigowet'] },
    { code: '036', name: 'Bomet', aliases: [], subCounties: ['Bomet Central', 'Bomet East', 'Chepalungu', 'Konoin', 'Sotik'] },
    { code: '037', name: 'Kakamega', aliases: [], subCounties: ['Butere', 'Ikolomani', 'Khwisero', 'Likuyani', 'Lugari', 'Lurambi (Kakamega Central)', 'Malava (Kakamega North)', 'Matete', 'Matungu', 'Mumias East', 'Mumias West', 'Navakholo', 'Shinyalu (Kakamega East)'] },
    { code: '038', name: 'Vihiga', aliases: [], subCounties: ['Emuhaya', 'Hamisi', 'Luanda', 'Sabatia', 'Vihiga'] },
    { code: '039', name: 'Bungoma', aliases: [], subCounties: ['Bumula', 'Bungoma Central (Kabuchai)', 'Bungoma East (Webuye East)', 'Bungoma North (Tongaren)', 'Bungoma South (Kanduyi)', 'Bungoma West (Sirisia)', 'Cheptais', 'Kimilili', 'Mt. Elgon', 'Webuye West'] },
    { code: '040', name: 'Busia', aliases: [], subCounties: ['Bunyala (Budalangi)', 'Butula', 'Nambale', 'Samia (Funyula)', 'Teso North', 'Teso South', 'Matayos'] },
    { code: '041', name: 'Siaya', aliases: [], subCounties: ['Alego Usonga', 'Bondo', 'Gem', 'Rarieda', 'Ugenya', 'Ugunja'] },
    { code: '042', name: 'Kisumu', aliases: [], subCounties: ['Kisumu Central', 'Kisumu East', 'Kisumu West', 'Muhoroni', 'Nyakach', 'Nyando', 'Seme'] },
    { code: '043', name: 'Homa Bay', aliases: [], subCounties: ['Homa Bay Town', 'Kabondo Kasipul', 'Karachuonyo', 'Kasipul', 'Mbita (Suba North)', 'Ndhiwa', 'Rangwe', 'Suba South'] },
    { code: '044', name: 'Migori', aliases: [], subCounties: ['Awendo', 'Kuria East', 'Kuria West', 'Mabera', 'Ntimaru', 'Nyatike', 'Rongo', 'Suna East', 'Suna West', 'Uriri'] },
    { code: '045', name: 'Kisii', aliases: [], subCounties: ['Bobasi', 'Bomachoge Borabu', 'Bomachoge Chache', 'Bonchari', 'Etago', 'Gucha', 'Gucha South', 'Kenyenya', 'Kisii Central', 'Kisii South', 'Kitutu Central', 'Marani', 'Masaba South', 'Nyamache', 'Sameta'] },
    { code: '046', name: 'Nyamira', aliases: [], subCounties: ['Borabu', 'Manga', 'Masaba North', 'Nyamira North', 'Nyamira South'] },
    { code: '047', name: 'Nairobi City', aliases: ['Nairobi'], subCounties: ['Dagoretti North', 'Dagoretti South', 'Embakasi Central', 'Embakasi East', 'Embakasi North', 'Embakasi South', 'Embakasi West', 'Kamukunji', 'Kasarani', 'Kibra', "Lang'ata", 'Makadara', 'Mathare', 'Roysambu', 'Ruaraka', 'Starehe', 'Westlands'] }
  ];

  const counties = countyData.map(county => ({
    code: county.code,
    id: `KE-${county.code}`,
    name: county.name,
    canonicalName: county.name,
    aliases: county.aliases,
    active: true,
    subCounties: county.subCounties.map((label, index) => {
      const aliasMatch = label.match(/^(.*?) \(([^)]+)\)$/);
      return {
        id: `KE-${county.code}-${String(index + 1).padStart(2, '0')}`,
        name: label,
        canonicalName: aliasMatch ? aliasMatch[1] : label,
        aliases: aliasMatch ? [aliasMatch[2]] : [],
        active: true
      };
    })
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = counties;
  if (root) root.PROPERTY_CONNECT_LOCATIONS = counties;
})(typeof window !== 'undefined' ? window : globalThis);
