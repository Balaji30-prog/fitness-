/* ==========================================================================
   FITZONE — Centralized Content & Business Configuration
   Update common business information here without touching core logic.
   NEVER place secret API keys, passwords, or Supabase service-role keys here.
   ========================================================================== */

window.FITZONE_CONFIG = {
  brand: {
    name: 'FITZONE',
    fullName: 'FITZONE – Gym & Fitness Club',
    tagline: 'Train Hard. Eat Smart. Stay Strong.',
    description:
      'FITZONE is a modern strength, conditioning, and lifestyle fitness club designed to support every stage of your training journey.'
  },

  // Backend / API Settings
  // When running via `node server/server.js`, same-origin `/api` is automatically used.
  // For future Supabase migration, configure only the public anon key & project URL via services/enquiry-service.js.
  api: {
    baseUrl: '/api',
    mode: 'auto' // 'auto' probes /api/health; falls back honestly to 'demo' mode if static hosting only
  },

  // Business Contact Details
  contact: {
    address: 'No 296/3 297, Sathyamoorthy Rd, near Sri Vaari Super Market, Arani Palayam',
    phone: '7010622566',
    email: 'balaji2909.s@gmail.com',
    hours: 'Open 24 Hours',
    // Configure digits only with country code (e.g. '919876543210'). Leave empty/placeholder to disable external link.
    whatsappNumber: '',
    whatsappMessage:
      'Hello FITZONE! I am interested in joining your gym. Please share your membership plans and available facilities.',
    // Google Maps place link shown on the contact page
    googleMapsUrl: 'https://maps.app.goo.gl/osoqyUxY7TRnsdqB9?g_st=aw',
    // Optional Google Maps iframe embed URL
    googleMapsEmbedUrl: ''
  },

  // Official Instagram account
  socials: [
    { id: 'instagram', label: 'Instagram', url: 'https://www.instagram.com/lee_fitness_center/' }
  ],

  // Gym Statistics — counters animate ONLY when `numericValue` is a valid finite number.
  // Keep `numericValue: null` while using placeholders so no fake claims are displayed.
  stats: [
    {
      id: 'members',
      label: 'Active Members',
      placeholder: '[Member Count]',
      numericValue: null,
      suffix: '+',
      icon: 'users'
    },
    {
      id: 'trainers',
      label: 'Professional Trainers',
      placeholder: '[Trainer Count]',
      numericValue: null,
      suffix: '+',
      icon: 'award'
    },
    {
      id: 'experience',
      label: 'Years of Experience',
      placeholder: '[Years]',
      numericValue: null,
      suffix: '+',
      icon: 'calendar'
    },
    {
      id: 'programs',
      label: 'Fitness Programs',
      placeholder: '[Program Count]',
      numericValue: null,
      suffix: '+',
      icon: 'target'
    }
  ],

  // About Benefits
  aboutBenefits: [
    'Modern fitness equipment',
    'Professional coaching',
    'Personalized workout programs',
    'Supportive fitness community',
    'Nutrition guidance',
    'Clean and organized training environment'
  ],

  // 6 Gym Facilities
  facilities: [
    {
      id: 'strength',
      num: '01',
      name: 'Strength Training Zone',
      icon: 'dumbbell',
      image: 'assets/images/facilities/facility-strength.jpg',
      alt: 'Matte black power racks and calibrated plates in the Strength Training Zone',
      description: 'Dedicated racks, benches, and plate-loaded stations built for structured progressive strength work.'
    },
    {
      id: 'cardio',
      num: '02',
      name: 'Cardio Training Zone',
      icon: 'heartPulse',
      image: 'assets/images/facilities/facility-cardio.jpg',
      alt: 'Modern treadmills and stair climbers inside the dark Cardio Training Zone',
      description: 'Conditioning machines for endurance building, heart-rate training, warm-ups, and active recovery.'
    },
    {
      id: 'functional',
      num: '03',
      name: 'Functional Fitness Zone',
      icon: 'zap',
      image: 'assets/images/facilities/facility-functional.jpg',
      alt: 'Sprint turf track, push sled, kettlebells, and plyometric boxes in the Functional Fitness Zone',
      description: 'Open turf space with sleds, kettlebells, ropes, and boxes designed for athletic movement.'
    },
    {
      id: 'free-weights',
      num: '04',
      name: 'Free Weights Area',
      icon: 'activity',
      image: 'assets/images/facilities/facility-freeweights.jpg',
      alt: 'Full rack of matte black dumbbells and adjustable benches in the Free Weights Area',
      description: 'Organized dumbbell racks, barbells, and adjustable benches in an uncluttered training floor.'
    },
    {
      id: 'personal-training',
      num: '05',
      name: 'Personal Training Zone',
      icon: 'shield',
      image: 'assets/images/facilities/facility-pt.jpg',
      alt: 'Coach guiding an athlete during a barbell squat form check in the Personal Training Zone',
      description: 'Focused coaching space for one-on-one technique review, accountability, and custom programming.'
    },
    {
      id: 'group-workout',
      num: '06',
      name: 'Group Workout Area',
      icon: 'users',
      image: 'assets/images/facilities/facility-group.jpg',
      alt: 'Structured studio floor prepared for small-group conditioning workouts',
      description: 'High-energy floor reserved for guided small-group circuits, mobility sessions, and conditioning classes.'
    }
  ],

  // Membership Plans
  memberships: [
    {
      id: 'monthly',
      name: 'Monthly Membership',
      duration: '1 Month',
      durationMonths: 1,
      price: '₹1,000/-',
      priceNote: 'For 1 month',
      featured: false,
      badge: '',
      features: [
        'Gym access',
        'Strength training facilities',
        'Cardio facilities',
        'Basic workout guidance'
      ]
    },
    {
      id: 'quarterly',
      name: 'Quarterly Membership',
      duration: '3 Months',
      durationMonths: 3,
      price: '₹2,500/-',
      priceNote: 'For 3 months',
      featured: true,
      badge: 'Recommended Plan',
      features: [
        'Gym access',
        'Structured workout guidance',
        'Fitness progress support',
        'Additional membership benefits'
      ]
    },
    {
      id: 'yearly',
      name: 'Yearly Membership',
      duration: '12 Months',
      durationMonths: 12,
      price: '₹10,000/-',
      priceNote: 'For 12 months',
      featured: false,
      badge: '',
      features: [
        'Gym access',
        'Long-term fitness support',
        'Personalized program options',
        'Additional membership benefits'
      ]
    }
  ],

  // Workout Programs (Beginner, Intermediate, Advanced)
  workouts: [
    {
      id: 'beginner-foundation',
      category: 'Beginner',
      name: 'Full-Body Foundation',
      image: 'assets/images/workouts/workout-beginner.jpg',
      alt: 'Athlete performing a controlled goblet squat with a dumbbell',
      description: 'Learn safe movement patterns, balanced full-body fundamentals, and steady cardio habits.',
      focus: 'Technique, Mobility & Consistency',
      details: {
        overview:
          'Designed for newcomers returning to or starting structured training. Emphasis is placed on gradual progression, proper exercise form, and sustainable consistency.',
        highlights: [
          'Basic strength training using machines and light dumbbells',
          'Walking and low-impact cardio exercises',
          'Full-body workout fundamentals',
          'Mobility and flexibility warm-up routines',
          'Exercise technique development with coach oversight'
        ],
        note: 'Always consult a qualified coach or healthcare professional before beginning a new exercise program. Stop if you experience pain or discomfort.'
      }
    },
    {
      id: 'beginner-mobility',
      category: 'Beginner',
      name: 'Mobility & Active Start',
      image: 'assets/images/facilities/facility-cardio.jpg',
      alt: 'Cardio and movement preparation zone inside FITZONE',
      description: 'Low-impact conditioning paired with joint mobility work to build confidence and daily stamina.',
      focus: 'Walking, Cardio & Flexibility',
      details: {
        overview:
          'A welcoming introductory routine pairing guided walking/incline cardio sessions with full-body stretching and core stability fundamentals.',
        highlights: [
          'Guided walking and steady-state cardio intervals',
          'Core bracing and posture fundamentals',
          'Hip, shoulder, and thoracic mobility drills',
          'Balanced recovery and cool-down habits'
        ],
        note: 'Intensity and duration should be adjusted to your current comfort and fitness level.'
      }
    },
    {
      id: 'intermediate-strength',
      category: 'Intermediate',
      name: 'Strength & Hypertrophy',
      image: 'assets/images/workouts/workout-intermediate.jpg',
      alt: 'Athlete performing a barbell bent-over row beside a black steel power rack',
      description: 'Progressive resistance programming targeting lean muscle development and balanced overall strength.',
      focus: 'Weight Training & Muscle Building',
      details: {
        overview:
          'Ideal for members already comfortable with core barbell and dumbbell movements who want structured splits and progressive overload tracking.',
        highlights: [
          'Structured strength development sessions',
          'Free-weight barbell and dumbbell training',
          'Muscle-building accessory volume',
          'Endurance pairings and recovery balance'
        ],
        note: 'Focus on controlled repetitions and steady load progression rather than maximal weights.'
      }
    },
    {
      id: 'intermediate-functional',
      category: 'Intermediate',
      name: 'Functional Endurance',
      image: 'assets/images/facilities/facility-functional.jpg',
      alt: 'Functional training sled, turf lane, and kettlebells',
      description: 'Combine kettlebells, sled work, and circuit intervals to improve stamina and real-world strength.',
      focus: 'Endurance & Functional Exercises',
      details: {
        overview:
          'A dynamic blend of resistance training and metabolic conditioning engineered to challenge work capacity across multiple planes of motion.',
        highlights: [
          'Kettlebell carries, swings, and functional patterns',
          'Sled pushes and turf conditioning blocks',
          'Aerobic and muscular endurance progression',
          'Core rotation and stability drills'
        ],
        note: 'Individual rest intervals can be scaled according to training readiness.'
      }
    },
    {
      id: 'advanced-performance',
      category: 'Advanced',
      name: 'Athletic Performance',
      image: 'assets/images/workouts/workout-advanced.jpg',
      alt: 'Focused athlete training with battle ropes and chalk dust in dark studio',
      description: 'High-intensity conditioning and advanced resistance training for experienced athletes.',
      focus: 'High-Intensity & Conditioning',
      details: {
        overview:
          'Structured for experienced lifters and athletes seeking demanding resistance blocks, explosive conditioning, and performance-focused periodization.',
        highlights: [
          'Advanced strength training progressions',
          'High-intensity conditioning intervals',
          'Performance development blocks',
          'Advanced resistance and barbell variations',
          'Athletic agility and work-capacity drills'
        ],
        note: 'Requires solid foundational technique. Supervision is recommended for high-intensity and technical lifts.'
      }
    },
    {
      id: 'advanced-power',
      category: 'Advanced',
      name: 'Strength & Conditioning Lab',
      image: 'assets/images/gallery/conditioning-ropes.jpg',
      alt: 'Athlete executing explosive conditioning battle rope waves',
      description: 'Periodized power blocks pairing compound strength lifts with structured energy-system work.',
      focus: 'Power & Advanced Resistance',
      details: {
        overview:
          'Focused training cycle built around disciplined volume management, technical barbell strength, and targeted conditioning finishers.',
        highlights: [
          'Compound lift periodization and technique refinement',
          'Energy-system conditioning protocols',
          'Fatigue management and deload scheduling',
          'Individualized coaching check-ins'
        ],
        note: 'Individual outcomes vary depending on consistency, nutrition, sleep, and training history.'
      }
    }
  ],

  // Nutrition Menu (All macro values are editable placeholders until verified by a qualified nutritionist)
  nutrition: [
    // Breakfast
    {
      id: 'oatmeal-bowl',
      category: 'Breakfast',
      name: 'Protein Oatmeal Bowl',
      image: 'https://images.unsplash.com/photo-1686344234276-dc3ac6f284ff?fm=jpg&q=80&w=900&auto=format&fit=crop',
      alt: 'Oatmeal bowl topped with berries and seeds',
      description: 'Warm rolled oats paired with protein source, seasonal berries, and seeds for steady morning energy.',
      calories: '[Value] kcal',
      protein: '[Value] g',
      carbs: '[Value] g',
      fat: '[Value] g',
      ingredients: ['Rolled oats', 'Choice of protein powder or milk', 'Fresh berries', 'Chia or flax seeds', 'Crushed nuts (optional)']
    },
    {
      id: 'veg-omelette',
      category: 'Breakfast',
      name: 'Vegetable Omelette',
      image: 'https://images.unsplash.com/photo-1525351484163-7529414344d8?fm=jpg&q=80&w=900&auto=format&fit=crop',
      alt: 'Freshly prepared egg and vegetable breakfast plate',
      description: 'Savory eggs folded with spinach, bell peppers, tomatoes, and herbs for a protein-forward start.',
      calories: '[Value] kcal',
      protein: '[Value] g',
      carbs: '[Value] g',
      fat: '[Value] g',
      ingredients: ['Whole eggs or egg whites', 'Baby spinach', 'Bell peppers & onion', 'Cherry tomatoes', 'Olive oil spray & herbs']
    },
    {
      id: 'yogurt-fruit-bowl',
      category: 'Breakfast',
      name: 'Greek Yogurt and Fruit Bowl',
      image: 'https://images.unsplash.com/photo-1488477181946-6428a0291777?fm=jpg&q=80&w=900&auto=format&fit=crop',
      alt: 'Creamy Greek yogurt bowl layered with fresh fruit',
      description: 'Thick Greek yogurt topped with sliced seasonal fruit, toasted oats, and a light crunch of nuts.',
      calories: '[Value] kcal',
      protein: '[Value] g',
      carbs: '[Value] g',
      fat: '[Value] g',
      ingredients: ['Plain Greek yogurt', 'Mixed berries or banana', 'Pumpkin seeds', 'Optional light drizzle of honey']
    },
    // Lunch
    {
      id: 'chicken-rice',
      category: 'Lunch',
      name: 'Grilled Chicken and Rice',
      image: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?fm=jpg&q=80&w=900&auto=format&fit=crop',
      alt: 'Balanced grilled protein bowl with fresh vegetables and grains',
      description: 'Seasoned grilled chicken breast served alongside steamed rice and crisp roasted greens.',
      calories: '[Value] kcal',
      protein: '[Value] g',
      carbs: '[Value] g',
      fat: '[Value] g',
      ingredients: ['Grilled chicken breast', 'Steamed brown or jasmine rice', 'Roasted broccoli', 'Mixed herbs & lemon']
    },
    {
      id: 'paneer-bowl',
      category: 'Lunch',
      name: 'Paneer and Vegetable Bowl',
      image: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?fm=jpg&q=80&w=900&auto=format&fit=crop',
      alt: 'Colorful vegetarian protein and roasted vegetable bowl',
      description: 'Lightly seared paneer paired with spiced seasonal vegetables and complex carbohydrate sides.',
      calories: '[Value] kcal',
      protein: '[Value] g',
      carbs: '[Value] g',
      fat: '[Value] g',
      ingredients: ['Low-fat paneer cubes', 'Bell peppers & zucchini', 'Leafy greens', 'Mild spice rub', 'Whole grain side']
    },
    {
      id: 'grain-salad',
      category: 'Lunch',
      name: 'Balanced Grain Salad',
      image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?fm=jpg&q=80&w=900&auto=format&fit=crop',
      alt: 'Fresh balanced grain and greens salad',
      description: 'Hearty whole grains tossed with colorful vegetables, legumes, and a light vinaigrette.',
      calories: '[Value] kcal',
      protein: '[Value] g',
      carbs: '[Value] g',
      fat: '[Value] g',
      ingredients: ['Cooked quinoa or millets', 'Cucumber & cherry tomatoes', 'Chickpeas or edamame', 'Lemon-olive oil dressing']
    },
    // Dinner
    {
      id: 'grilled-fish',
      category: 'Dinner',
      name: 'Grilled Fish and Vegetables',
      image: 'https://images.unsplash.com/photo-1467003909585-2f8a72700288?fm=jpg&q=80&w=900&auto=format&fit=crop',
      alt: 'Grilled fish fillet plated with seasonal vegetables',
      description: 'Herb-grilled fish fillet paired with tender steamed and roasted vegetables for a light evening meal.',
      calories: '[Value] kcal',
      protein: '[Value] g',
      carbs: '[Value] g',
      fat: '[Value] g',
      ingredients: ['White fish or salmon fillet', 'Asparagus or green beans', 'Lemon & garlic seasoning', 'Side mixed salad']
    },
    {
      id: 'tofu-brown-rice',
      category: 'Dinner',
      name: 'Tofu and Brown Rice',
      image: 'https://images.unsplash.com/photo-1543339308-43e59d6b73a6?fm=jpg&q=80&w=900&auto=format&fit=crop',
      alt: 'Plant-based tofu and brown rice dinner bowl',
      description: 'Crispy pan-seared tofu glazed gently with ginger and garlic over fiber-rich brown rice.',
      calories: '[Value] kcal',
      protein: '[Value] g',
      carbs: '[Value] g',
      fat: '[Value] g',
      ingredients: ['Firm tofu cubes', 'Cooked brown rice', 'Steamed broccoli & carrots', 'Sesame seeds & ginger']
    },
    {
      id: 'protein-salad',
      category: 'Dinner',
      name: 'Protein-Rich Salad',
      image: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?fm=jpg&q=80&w=900&auto=format&fit=crop',
      alt: 'Fresh protein-rich evening salad bowl',
      description: 'Crisp leafy greens topped with lean protein, roasted vegetables, and healthy fats.',
      calories: '[Value] kcal',
      protein: '[Value] g',
      carbs: '[Value] g',
      fat: '[Value] g',
      ingredients: ['Mixed salad greens', 'Grilled lean protein or beans', 'Avocado slices', 'Light herb dressing']
    },
    // Healthy Snacks
    {
      id: 'mixed-nuts',
      category: 'Healthy Snacks',
      name: 'Mixed Nuts',
      image: 'https://images.unsplash.com/photo-1599599810769-bcde5a160d32?fm=jpg&q=80&w=900&auto=format&fit=crop',
      alt: 'Portioned assortment of roasted mixed nuts',
      description: 'A measured handful of unsalted almonds, walnuts, and cashews for convenient afternoon energy.',
      calories: '[Value] kcal',
      protein: '[Value] g',
      carbs: '[Value] g',
      fat: '[Value] g',
      ingredients: ['Raw or dry-roasted almonds', 'Walnuts', 'Cashews', 'Pumpkin seeds (optional)']
    },
    {
      id: 'fruit-yogurt',
      category: 'Healthy Snacks',
      name: 'Fruit and Yogurt',
      image: 'https://images.unsplash.com/photo-1488477181946-6428a0291777?fm=jpg&q=80&w=900&auto=format&fit=crop',
      alt: 'Fresh fruit served with plain yogurt',
      description: 'Light post-workout snack combining refreshing fruit carbohydrates with creamy protein-rich yogurt.',
      calories: '[Value] kcal',
      protein: '[Value] g',
      carbs: '[Value] g',
      fat: '[Value] g',
      ingredients: ['Plain yogurt', 'Chopped apple, berries, or papaya', 'Pinch of cinnamon']
    },
    {
      id: 'protein-smoothie',
      category: 'Healthy Snacks',
      name: 'Protein Smoothie',
      image: 'https://images.unsplash.com/photo-1553530666-ba11a7da3888?fm=jpg&q=80&w=900&auto=format&fit=crop',
      alt: 'Chilled blended protein smoothie glass',
      description: 'Quick blended smoothie pairing milk or water, protein powder, banana, and ice for easy refueling.',
      calories: '[Value] kcal',
      protein: '[Value] g',
      carbs: '[Value] g',
      fat: '[Value] g',
      ingredients: ['Milk or plant-based alternative', '1 scoop protein (as preferred)', 'Frozen banana or berries', 'Ice cubes']
    }
  ],

  // Official trainer profile
  trainers: [
    {
      id: 'trainer-1',
      name: 'Coach Premiee',
      designation: 'Trainer',
      experience: 'Contact for details',
      image: 'assets/images/facilities/facility-pt.jpg',
      alt: 'Personal training session at the gym',
      specialities: [],
      bio: 'Connect with Coach Premiee on Instagram for training enquiries.',
      instagram: 'https://www.instagram.com/coach_premiee/'
    }
  ],

  // Gallery Photos (Authorized local assets only — no stock transformations claimed as FITZONE results)
  gallery: [
    {
      id: 'gal-1',
      category: 'Gym Interior',
      title: 'Main Training Floor',
      image: 'assets/images/about/about-interior.jpg',
      alt: 'FITZONE dark architectural concrete main training floor',
      wide: true
    },
    {
      id: 'gal-2',
      category: 'Fitness Equipment',
      title: 'Power Rack Lineup',
      image: 'assets/images/facilities/facility-strength.jpg',
      alt: 'Matte black power racks and calibrated plates'
    },
    {
      id: 'gal-3',
      category: 'Fitness Equipment',
      title: 'Free Weights Rack',
      image: 'assets/images/facilities/facility-freeweights.jpg',
      alt: 'Symmetrical matte black dumbbell rack and adjustable benches'
    },
    {
      id: 'gal-4',
      category: 'Workout Sessions',
      title: 'Barbell Technique',
      image: 'assets/images/workouts/workout-intermediate.jpg',
      alt: 'Athlete performing controlled barbell bent-over row'
    },
    {
      id: 'gal-5',
      category: 'Personal Training',
      title: 'One-on-One Coaching',
      image: 'assets/images/facilities/facility-pt.jpg',
      alt: 'Coach checking squat mechanics during personal training'
    },
    {
      id: 'gal-6',
      category: 'Group Fitness',
      title: 'Turf Conditioning Zone',
      image: 'assets/images/facilities/facility-functional.jpg',
      alt: 'Indoor sprint turf lane prepared for group conditioning'
    },
    {
      id: 'gal-7',
      category: 'Workout Sessions',
      title: 'Battle Ropes Intensity',
      image: 'assets/images/workouts/workout-advanced.jpg',
      alt: 'High-intensity battle rope waves with chalk dust',
      wide: true
    },
    {
      id: 'gal-8',
      category: 'Trainer Activities',
      title: 'Goblet Squat Coaching',
      image: 'assets/images/workouts/workout-beginner.jpg',
      alt: 'Demonstration of goblet squat depth and posture'
    },
    {
      id: 'gal-9',
      category: 'Gym Interior',
      title: 'Cardio Deck',
      image: 'assets/images/facilities/facility-cardio.jpg',
      alt: 'Modern cardio deck with evening city lighting'
    },
    {
      id: 'gal-10',
      category: 'Transformation Stories',
      title: 'Sprint Track Showcase (Authorized Placeholder)',
      image: 'assets/images/hero/cta-banner.jpg',
      alt: 'Athletic sprinter on indoor turf track — placeholder for future authorized member stories'
    }
  ],

  // Video Gallery (Configurable — leave videoUrl empty until authorized MP4/WebM files are added to assets/videos/)
  videos: [
    {
      id: 'vid-1',
      title: 'Club Tour & Training Floor',
      category: 'Gym Tour',
      thumbnail: 'assets/images/about/about-interior.jpg',
      videoUrl: '', // e.g. 'assets/videos/club-tour.mp4'
      note: 'Add an authorized MP4/WebM file path in js/config.js to enable native video playback here.'
    },
    {
      id: 'vid-2',
      title: 'Strength & Conditioning Highlights',
      category: 'Workout Preview',
      thumbnail: 'assets/images/workouts/workout-advanced.jpg',
      videoUrl: '',
      note: 'Configure your gym highlight reel in js/config.js (muted preview recommended).'
    },
    {
      id: 'vid-3',
      title: 'Personal Coaching Experience',
      category: 'Coaching',
      thumbnail: 'assets/images/facilities/facility-pt.jpg',
      videoUrl: '',
      note: 'Add an authorized coaching clip in js/config.js to showcase your training team.'
    }
  ],

  // Testimonials — CLEARLY marked demonstration placeholders (no fabricated reviews)
  testimonials: [
    {
      initials: 'M1',
      name: '[Member Name Placeholder 1]',
      membership: 'Quarterly Membership',
      rating: '[Rating Placeholder]',
      quote:
        'Demonstration testimonial slot. Replace this text with genuine, verified member feedback after permission is obtained from the member.'
    },
    {
      initials: 'M2',
      name: '[Member Name Placeholder 2]',
      membership: 'Yearly Membership',
      rating: '[Rating Placeholder]',
      quote:
        'Demonstration testimonial slot. Share an authentic member story describing their coaching experience, environment, and training routine.'
    },
    {
      initials: 'M3',
      name: '[Member Name Placeholder 3]',
      membership: 'Monthly Membership',
      rating: '[Rating Placeholder]',
      quote:
        'Demonstration testimonial slot. Update all quotes, names, and ratings inside js/config.js before publishing live customer reviews.'
    }
  ],

  // Frequently Asked Questions (Editable business answers)
  faqs: [
    {
      question: 'How do I join FITZONE?',
      answer:
        'You can submit a membership enquiry through the Contact form below or complete our Online Membership Registration form directly on this page. Our team will confirm plan details and schedule your onboarding visit.'
    },
    {
      question: 'Is the gym suitable for beginners?',
      answer:
        'Yes. Our Beginner program category focuses on exercise technique, mobility, and gradual full-body fundamentals so newcomers can train safely and build confidence.'
    },
    {
      question: 'Are personal training sessions available?',
      answer:
        'One-on-one personal training options are available inside our dedicated Personal Training Zone. Contact us or select a trainer card to enquire about availability and schedules.'
    },
    {
      question: 'What membership plans are available?',
      answer:
        'FITZONE offers 1-month membership for ₹1,000/-, 3-month membership for ₹2,500/-, and annual membership for ₹10,000/-. '
    },
    {
      question: 'What are the gym opening hours?',
      answer:
        'FITZONE is open 24 hours a day.'
    },
    {
      question: 'Can I visit the gym before purchasing a membership?',
      answer:
        'Yes, prospective members are welcome to enquire about a guided facility tour before choosing a membership plan. Send us a message to arrange a convenient time.'
    },
    {
      question: 'How can I contact a trainer?',
      answer:
        'Click "Enquire Now" on any trainer profile card in the Meet Your Coaches section. Your enquiry form message will automatically pre-fill with that trainer’s name.'
    }
  ]
};
