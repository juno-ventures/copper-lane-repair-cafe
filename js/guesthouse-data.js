/**
 * The guesthouse's rooms, extras, fees, house rules and existing bookings.
 *
 * Prices are whole US cents. policies.html shows the same fees and
 * cancellation tiers to guests, so change both together.
 */
export class GuesthouseData {
  /** The rooms. The weekend rate is for Friday and Saturday nights. */
  static ROOMS = [
    {
      id: "harbor-view",
      name: "Wet Tile Saw",
      beds: "Cuts tiles up to 600 mm",
      maxGuests: 2,
      nightlyRate: 14500,
      weekendRate: 17500,
      amenities: ["Diamond blade and water tray included", "Carry case", "Spare blade"],
      accessibility: "Weighs 22 kg. Bring a helper or a trolley to collect it.",
      petFriendly: false,
    },
    {
      id: "lantern",
      name: "Pressure Washer",
      beds: "140 bar, electric",
      maxGuests: 3,
      nightlyRate: 12500,
      weekendRate: 15000,
      amenities: ["Patio cleaner nozzle", "Carry case", "10 m hose"],
      accessibility: "Needs an outdoor tap and a power socket within 10 m.",
      petFriendly: false,
    },
    {
      id: "garden",
      name: "Extension Ladder",
      beds: "For gutters, roofs and high walls",
      maxGuests: 2,
      nightlyRate: 13500,
      weekendRate: 16000,
      amenities: ["Stabiliser bar", "Tool tray", "Ladder stand-off"],
      accessibility: "Kept by the side gate, easy to load into a car.",
      petFriendly: true,
    },
    {
      id: "net-loft",
      name: "Floor Sander",
      beds: "Belt sander, 200 mm drum",
      maxGuests: 4,
      nightlyRate: 21000,
      weekendRate: 25000,
      amenities: ["Dust bag and edging attachment", "Spare sanding belts", "Ear defenders"],
      accessibility: "Weighs 45 kg. We help you load it at the counter.",
      petFriendly: false,
    },
  ];

  /** Extras. Each price is per "user per day", per "day" or per "loan". */
  static EXTRAS = [
    {
      id: "safety kit",
      name: "Safety kit (goggles and gloves)",
      price: 1400,
      per: "user per day",
    },
    {
      id: "parking",
      name: "Spare battery or blade",
      price: 1000,
      per: "day",
    },
    {
      id: "late-checkout",
      name: "Late return until 1 pm",
      price: 2500,
      per: "loan",
    },
  ];

  /** The cleaning fee, once per stay. */
  static CLEANING_FEE = 3000;

  /** The Marrow Point tourist tax, per guest per night. */
  static TOURIST_TAX = 250;

  /** Stays that include a Saturday night need at least this many nights. */
  static SATURDAY_MIN_NIGHTS = 2;

  /** The longest stay guests can book online. */
  static MAX_NIGHTS = 14;

  /**
   * Cancellation tiers, checked in order. A tier applies when check-in is at
   * least minDays away. feeShare is the part of the room charge we keep.
   */
  static CANCELLATION_TIERS = [
    {
      minDays: 7,
      feeShare: 0,
      rule: "7 or more days before pick-up: free",
    },
    {
      minDays: 2,
      feeShare: 0.5,
      rule: "2 to 6 days before pick-up: 50% of the tool charge",
    },
    {
      minDays: 0,
      feeShare: 1,
      rule: "the day before or the day of pick-up: the full tool charge",
    },
  ];

  /** Arrival times guests can choose. Check-in is from 3 pm to 9 pm. */
  static ARRIVAL_TIMES = ["3 pm to 5 pm", "5 pm to 7 pm", "7 pm to 9 pm", "After 9 pm (self pick-up)"];

  /**
   * Bookings other guests have made. daysFromToday is the number of days from
   * today to check-in, so the bookings move with the date.
   */
  static EXISTING_BOOKINGS = [
    {
      code: "TW-7KQ2",
      roomId: "harbor-view",
      firstName: "Iris",
      lastName: "Pell",
      daysFromToday: 0,
      nights: 3,
      guests: 2,
    },
    {
      code: "TW-M3XD",
      roomId: "garden",
      firstName: "Tomas",
      lastName: "Reyes",
      daysFromToday: 1,
      nights: 4,
      guests: 2,
    },
    {
      code: "TW-C8VN",
      roomId: "lantern",
      firstName: "Ada",
      lastName: "Marsh",
      daysFromToday: 2,
      nights: 2,
      guests: 3,
    },
    {
      code: "TW-9PLF",
      roomId: "net-loft",
      firstName: "June",
      lastName: "Okoro",
      daysFromToday: 2,
      nights: 4,
      guests: 4,
    },
    {
      code: "TW-R2TB",
      roomId: "harbor-view",
      firstName: "Leo",
      lastName: "Fenn",
      daysFromToday: 6,
      nights: 4,
      guests: 2,
    },
    {
      code: "TW-W6HJ",
      roomId: "garden",
      firstName: "Mina",
      lastName: "Castell",
      daysFromToday: 9,
      nights: 7,
      guests: 1,
    },
    {
      code: "TW-4DZS",
      roomId: "lantern",
      firstName: "Noel",
      lastName: "Ashby",
      daysFromToday: 11,
      nights: 3,
      guests: 2,
    },
    {
      code: "TW-K5GY",
      roomId: "net-loft",
      firstName: "Ruth",
      lastName: "Delacroix",
      daysFromToday: 15,
      nights: 6,
      guests: 3,
    },
    {
      code: "TW-P7NE",
      roomId: "harbor-view",
      firstName: "Sam",
      lastName: "Whitlow",
      daysFromToday: 19,
      nights: 2,
      guests: 2,
    },
    {
      code: "TW-B3QA",
      roomId: "garden",
      firstName: "Ola",
      lastName: "Brennan",
      daysFromToday: 27,
      nights: 10,
      guests: 2,
    },
    {
      code: "TW-H8WD",
      roomId: "harbor-view",
      firstName: "Cora",
      lastName: "Baptiste",
      daysFromToday: 33,
      nights: 5,
      guests: 2,
    },
    {
      code: "TW-F2RU",
      roomId: "lantern",
      firstName: "Bea",
      lastName: "Laurent",
      daysFromToday: 41,
      nights: 6,
      guests: 2,
    },
    {
      code: "TW-T9MC",
      roomId: "net-loft",
      firstName: "Hal",
      lastName: "Quint",
      daysFromToday: 48,
      nights: 3,
      guests: 4,
    },
  ];

  /**
   * Find a room or an extra by its id.
   *
   * :param list: ROOMS or EXTRAS
   * :param id: the id to look for
   * :return: the matching item, or null
   */
  static findById(list, id) {
    for (const item of list) {
      if (item.id === id) return item;
    }
    return null;
  }
}
