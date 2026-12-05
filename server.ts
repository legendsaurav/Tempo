import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import type { Chat } from '@google/genai';
import { fallbackData } from './seed-export.ts';

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const MODEL_ID = 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error('GEMINI_API_KEY is not configured. Set it in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// --- Assumed AI Department CSV Data (matches AI_PROFESSOR_PHOTOS in App.tsx) ---
const AI_DEPARTMENT_CSV = [
  'Professor Name,Research Area,PhD From,Email,Website',
  '"Dr. Santosh Kumar Vipparthi","Computer Vision, Deep Learning, Medical Image Analysis","IIT Delhi","skvipparthi@iitrpr.ac.in","https://www.iitrpr.ac.in/ai/santosh-vipparthi"',
  '"Dr. Abhinav Kumar","Wireless Communications, 5G/6G, AI for Networks","IIT Kanpur","abhinav.kumar@iitrpr.ac.in","https://www.iitrpr.ac.in/ai/abhinav-kumar"',
  '"Dr. Anusha Prakash","Speech Processing, Spoken Language Understanding, ASR","IIT Madras","anusha.prakash@iitrpr.ac.in","https://www.iitrpr.ac.in/ai/anusha-prakash"',
  '"Dr. Awaneesh Kumar Yadav","Cyber Security, Cryptography, Trustworthy AI","IIT Patna","awaneesh.yadav@iitrpr.ac.in","https://www.iitrpr.ac.in/ai/awaneesh-yadav"',
  '"Dr. Abhilasha Nanda","Machine Learning, Healthcare Informatics, Biosignal Processing","IIT Kharagpur","abhilasha.nanda@iitrpr.ac.in","https://www.iitrpr.ac.in/ai/abhilasha-nanda"',
  '"Dr. Mayuresh S. Pardeshi","Natural Language Processing, Knowledge Graphs, Recommender Systems","National Taiwan University","mayuresh@iitrpr.ac.in","https://www.iitrpr.ac.in/ai/mayuresh-pardeshi"',
  '"Dr. Puneet Kumar","Multimodal AI, Affective Computing, Explainable AI","IIT Roorkee","puneet.kumar@iitrpr.ac.in","https://www.iitrpr.ac.in/ai/puneet-kumar"',
  '"Dr. Rakesh Sanodiya","Transfer Learning, Domain Adaptation, Representation Learning","IIT Patna","rakesh.sanodiya@iitrpr.ac.in","https://www.iitrpr.ac.in/ai/rakesh-sanodiya"',
  '"Dr. Tanushree Meena","Medical Imaging, Computer Vision, Edge AI","IIT Jodhpur","tanushree.meena@iitrpr.ac.in","https://www.iitrpr.ac.in/ai/tanushree-meena"',
  '"Dr. Vandana Bharti","Evolutionary Computation, Multi-Objective Optimization, Data Mining","IIT Patna","vandana.bharti@iitrpr.ac.in","https://www.iitrpr.ac.in/ai/vandana-bharti"',
  '"Dr. Ashwani Sharma","RF & Microwave Sensing, Smart Antennas, ML for Electromagnetics","IIT Delhi","ashwani.sharma@iitrpr.ac.in","https://www.iitrpr.ac.in/ai/ashwani-sharma"',
  '"Dr. Brajesh Rawat","Nanoelectronics, Neuromorphic Computing, Hardware AI","IIT Bombay","brajesh.rawat@iitrpr.ac.in","https://www.iitrpr.ac.in/ai/brajesh-rawat"',
  '"Dr. Sudeepta Mishra","IoT Systems, Vehicular Networks, Edge Intelligence","IIT Madras","sudeepta.mishra@iitrpr.ac.in","https://www.iitrpr.ac.in/ai/sudeepta-mishra"',
  '"Dr. Sujata Pal","Opportunistic Networks, Sensor Networks, AI-Enabled IoT","IIT Kharagpur","sujata.pal@iitrpr.ac.in","https://www.iitrpr.ac.in/ai/sujata-pal"',
  '"Dr. Shashi Shekhar Jha","Multi-Agent Systems, Reinforcement Learning, Robotics","IIT Guwahati","shashi@iitrpr.ac.in","https://www.iitrpr.ac.in/ai/shashi-jha"',
  '"Dr. Mukesh Kumar Saini","Multimedia Systems, Video Analytics, Surveillance AI","NUS Singapore","mukesh@iitrpr.ac.in","https://www.iitrpr.ac.in/ai/mukesh-saini"',
  '"Dr. Nitin Auluck","Distributed Computing, Cloud Scheduling, Sustainable AI Systems","University of Cincinnati","nitin@iitrpr.ac.in","https://www.iitrpr.ac.in/ai/nitin-auluck"',
  '"Dr. Arun Kumar","Structural Health Monitoring, Smart Civil Infrastructure, AI Sensing","IIT Roorkee","arun.kumar@iitrpr.ac.in","https://www.iitrpr.ac.in/ai/arun-kumar"',
  '"Dr. Chandan Kumar Behera","Bio-inspired Computing, Applied AI Systems","IIT Ropar","chandan.behera@iitrpr.ac.in","https://www.iitrpr.ac.in/ai/chandan-behera"'
].join('\n');

// --- In-memory Application State ---
const appData: {
  departments: any[];
  branches: Record<string, any>;
  professors: Record<string, any>;
  news: any[];
} = JSON.parse(JSON.stringify(fallbackData));

const visitors: Array<{ id: string; name: string; email: string; role: string; location: string; created_at: string }> = [
  { id: 'v_1', name: 'Mohi Modi', email: 'mohi.modi@iitrpr.ac.in', role: 'Student at IIT ROPAR', location: 'Rajasthan, India', created_at: new Date(Date.now() - 86400000).toISOString() },
  { id: 'v_2', name: 'Harsh Yadav', email: 'harsh.yadav@iitrpr.ac.in', role: 'Student at IIT ROPAR', location: 'Pune, India', created_at: new Date(Date.now() - 43200000).toISOString() },
  { id: 'v_3', name: 'Ankit Mittal', email: 'ankit.mittal@iitrpr.ac.in', role: 'Research Intern', location: 'Noida, India', created_at: new Date(Date.now() - 18000000).toISOString() },
  { id: 'v_4', name: 'Aditya Verma', email: 'aditya.verma@iitrpr.ac.in', role: 'Student at IIT ROPAR', location: 'Indore, India', created_at: new Date(Date.now() - 7200000).toISOString() },
];

const guestLocks = new Map<string, { targetProfessorId: string; targetProfessorName: string; branchName: string; lockedAt: string }>();
const internshipRequests = new Map<string, { email: string; professorId: string; professorName: string; branchName: string; message: string; resumeName: string; resumeLink: string; createdAt: number; stage: 'submitted' | 'under_review' | 'accepted' | 'declined' }>();
const interviewSessions = new Map<string, { id: string; createdAt: number; payload: any }>();
const chatSessions = new Map<string, Chat>();
let lastInterviewSelection: any = null;

// --- IIT Ropar Interactive Showcase Workbench Data (Labs, Startups, Patents, Campus Life) ---
export interface IitRoparShowcaseItem {
  id: string;
  lens: 'labs' | 'startups' | 'patents' | 'campus';
  code: string;
  title: string;
  subtitle: string;
  metric: string;
  description: string;
  equipmentOrStack: string[];
  engagementPath: string;
  departmentId: string;
  departmentLabel: string;
  relatedSeminarCategory?: 'AI & Computing' | 'Hardware & Energy' | 'Sustainability & Bio';
}

const IIT_ROPAR_SHOWCASE_ITEMS: IitRoparShowcaseItem[] = [
  // 1. Research Testbeds & Labs
  {
    id: 'lab_awadh_cps',
    lens: 'labs',
    code: 'LAB-01 · iHub AWaDH',
    title: 'Agriculture & Water Cyber-Physical Testbed',
    subtitle: 'LoRaWAN Field Telemetry & Smart Irrigation Grid',
    metric: '340+ Field Nodes Active',
    description: 'Engineers low-power sub-GHz sensor meshes measuring soil moisture, salinity, and canal flow across Rupnagar and Malwa watersheds, paired with TinyML drift-calibration firmware.',
    equipmentOrStack: ['STM32WL LoRa Nodes', 'Weather & Soil Probes', 'Edge TinyML Gateway', 'Agri-IoT Cloud'],
    engagementPath: 'Open for B.Tech projects, summer IoT fellowships & field deployment testing',
    departmentId: 'dept_ee',
    departmentLabel: 'Electrical Engineering',
    relatedSeminarCategory: 'Sustainability & Bio',
  },
  {
    id: 'lab_vlsi_neuromorphic',
    lens: 'labs',
    code: 'LAB-02 · VLSI & Silicon',
    title: 'Neuromorphic & Secure RISC-V Hardware Lab',
    subtitle: 'Sub-Watt Spiking Compute & Side-Channel Resilient Cores',
    metric: '65nm Tape-Out Ready',
    description: 'Designs event-driven spiking neural accelerators and fault-tolerant cryptographic co-processors verified across FPGA glitch rigs and full RTL-to-GDSII silicon workflows.',
    equipmentOrStack: ['Cadence Virtuoso & Innovus', 'Artix-7 / Zynq FPGA Rigs', 'EM Side-Channel Probe', 'RISC-V Cores'],
    engagementPath: 'Supports M.Tech/PhD chip tape-outs and undergraduate RTL verification internships',
    departmentId: 'dept_ee',
    departmentLabel: 'Electrical Engineering',
    relatedSeminarCategory: 'Hardware & Energy',
  },
  {
    id: 'lab_caids_ai',
    lens: 'labs',
    code: 'LAB-03 · CAIDS Compute',
    title: 'Multimodal Vision & Indic Speech Intelligence Lab',
    subtitle: 'Code-Switched ASR, Radiology Screening & GPU Clusters',
    metric: '19 AI Faculty · 240+ Papers',
    description: 'Builds clinical imaging models, Punjabi-Hindi-English classroom speech recognition adapters, and distributed KV-cache schedulers on multi-GPU training nodes.',
    equipmentOrStack: ['Multi-GPU A100 Cluster', 'Indic Classroom Corpus', 'Conformer LoRA Stack', 'Medical DICOM Hub'],
    engagementPath: 'Open research track with Dept. of AI faculty and cross-disciplinary PhD mentors',
    departmentId: 'dept_ai',
    departmentLabel: 'Artificial Intelligence',
    relatedSeminarCategory: 'AI & Computing',
  },
  {
    id: 'lab_h2_thermal',
    lens: 'labs',
    code: 'LAB-04 · Clean Energy',
    title: 'Green Hydrogen PEM & Thermal Storage Facility',
    subtitle: 'Low-Iridium Electrocatalysts & Battery Cooling Loops',
    metric: '500-Hr Cell Durability',
    description: 'Develops porous non-precious anode catalysts for PEM water electrolyzers alongside phase-change thermal management rigs for electric two-wheelers and industrial heat.',
    equipmentOrStack: ['25 cm² PEM Test Station', 'EIS Impedance Analyzer', 'Battery Thermal Tunnel', 'Catalyst Synthesis'],
    engagementPath: 'Collaborates with chemical & mechanical scholars on clean-tech prototypes',
    departmentId: 'dept_ch',
    departmentLabel: 'Chemical Engineering',
    relatedSeminarCategory: 'Sustainability & Bio',
  },

  // 2. Startups & Incubation (TBIF)
  {
    id: 'st_krishisense',
    lens: 'startups',
    code: 'TBIF-01 · AgriTech',
    title: 'KrishiPulse Autonomous Weather & Frost Units',
    subtitle: 'Incubated at TBIF & iHub AWaDH Seed Fund',
    metric: '4,200+ Farmers Served',
    description: 'Student-and-scholar spinout deploying solar microclimate pods that warn orchard and wheat growers 18 hours before frost or blight humidity spikes via vernacular voice alerts.',
    equipmentOrStack: ['IP67 Solar Sensor Pod', 'Vernacular IVR Alerts', 'NB-IoT Telemetry'],
    engagementPath: 'Hiring embedded C & dashboard interns from IIT Ropar every semester',
    departmentId: 'dept_cs',
    departmentLabel: 'Computer Science & Engg.',
    relatedSeminarCategory: 'Sustainability & Bio',
  },
  {
    id: 'st_mediscan_edge',
    lens: 'startups',
    code: 'TBIF-02 · MedTech',
    title: 'VayuSight Portable Pulmonary & ECG Triage Kit',
    subtitle: 'MeitY TIDE 2.0 & Biomedical Translation Cohort',
    metric: '12 Primary Health Pilots',
    description: 'Battery-powered rural screening unit combining edge biosignal classification with automated lung-sound triage for sub-district clinics across Punjab and Himachal.',
    equipmentOrStack: ['ARM Cortex-M55 Edge', 'Biosignal Analog Front-End', 'Offline Triage App'],
    engagementPath: 'Joint clinical validation sprint with Biomedical & AI research scholars',
    departmentId: 'dept_me',
    departmentLabel: 'Mechanical Engineering',
    relatedSeminarCategory: 'AI & Computing',
  },
  {
    id: 'st_indusvolt',
    lens: 'startups',
    code: 'TBIF-03 · EV Systems',
    title: 'SatlujDrive Smart BMS & Swappable Pack Telemetry',
    subtitle: 'NIDHI-PRAYAS Hardware Prototyping Cohort',
    metric: '₹1.8 Cr Follow-On Grant',
    description: 'Cell-level impedance tracking and active thermal balancing hardware built by EE & ME graduates to extend LFP battery pack cycle life in high-heat Indian fleets.',
    equipmentOrStack: ['CAN-FD BMS PCB', 'State-of-Health Kalman', 'Thermal Manifold'],
    engagementPath: 'Open CAD & firmware co-op seats inside TBIF Prototyping Wing',
    departmentId: 'dept_ee',
    departmentLabel: 'Electrical Engineering',
    relatedSeminarCategory: 'Hardware & Energy',
  },
  {
    id: 'st_deepverif',
    lens: 'startups',
    code: 'TBIF-04 · Silicon EDA',
    title: 'RoparSilicon Formal RTL Assertion Checker',
    subtitle: 'Semiconductor Startup Incubation Track',
    metric: '3 Fabless Design Clients',
    description: 'Automated security-property linting tool for RISC-V peripheral buses that flags clock-glitch bypass paths before FPGA synthesis.',
    equipmentOrStack: ['SystemVerilog Assertions', 'Yosys Open Flow', 'Fault Trace Analyzer'],
    engagementPath: 'Founded by VLSI PhD alumni; mentors final-year RTL capstone teams',
    departmentId: 'dept_cs',
    departmentLabel: 'Computer Science & Engg.',
    relatedSeminarCategory: 'Hardware & Energy',
  },

  // 3. Patents & Tech Transfers
  {
    id: 'pat_stubble_bio',
    lens: 'patents',
    code: 'PAT-2025 · Granted',
    title: 'Low-Emission Paddy Stubble Pelletizing & Binder Process',
    subtitle: 'Licensed to Punjab Clean Biomass Co-ops',
    metric: '18 Tons/Day Pilot Output',
    description: 'Torrefaction-assisted briquetting process converting agricultural paddy residue into high-calorific industrial boiler pellets to curb winter stubble burning.',
    equipmentOrStack: ['Torrefaction Reactor', 'Natural Lignin Binder', 'Bomb Calorimetry'],
    engagementPath: 'Transferred to regional industry partners via IIT Ropar IPR Cell',
    departmentId: 'dept_ch',
    departmentLabel: 'Chemical Engineering',
    relatedSeminarCategory: 'Sustainability & Bio',
  },
  {
    id: 'pat_glaucoma_cam',
    lens: 'patents',
    code: 'PAT-2025 · Filed',
    title: 'Smartphone-Mountable Non-Mydriatic Fundus Lens & AI Sorter',
    subtitle: 'Optics + Edge Vision Transfer Ready',
    metric: '96.2% Screening Sensitivity',
    description: 'Compact 3D-printed aspheric attachment and glare-suppression pipeline turning standard clinic phones into retinal screening cameras without pupil-dilating drops.',
    equipmentOrStack: ['Aspheric Optical Train', 'ONNX Mobile Classifier', 'SLA Optical Resin'],
    engagementPath: 'Available for MedTech manufacturing licensing & field trials',
    departmentId: 'dept_ai',
    departmentLabel: 'Artificial Intelligence',
    relatedSeminarCategory: 'AI & Computing',
  },
  {
    id: 'pat_bridge_shm',
    lens: 'patents',
    code: 'PAT-2024 · Granted',
    title: 'Ambient Vibration Modal Estimator for Himalayan Bridges',
    subtitle: 'Zero-Traffic Structural Health Telemetry',
    metric: '7 Highway Bridges Monitored',
    description: 'MEMS accelerometer array extracting micro-crack stiffness shifts from wind and ambient traffic vibrations without closing bridge lanes.',
    equipmentOrStack: ['Tri-Axial MEMS Nodes', 'Operational Modal DSP', 'Solar LoRa Backhaul'],
    engagementPath: 'Deployed with Civil Infrastructure teams along NH-205 corridors',
    departmentId: 'dept_ce',
    departmentLabel: 'Civil Engineering',
    relatedSeminarCategory: 'Hardware & Energy',
  },
  {
    id: 'pat_water_arsenic',
    lens: 'patents',
    code: 'PAT-2024 · Granted',
    title: 'Continuous Electrochemical Heavy-Metal Water Sensor',
    subtitle: 'Sub-ppb Arsenic & Fluoride Detection Cartridge',
    metric: '< 90 Sec Field Readout',
    description: 'Screen-printed graphene-oxide electrode strip delivering laboratory-grade groundwater contamination alerts in rural handpumps without reagent prep.',
    equipmentOrStack: ['Graphene Electrode Strip', 'Potentiostat Handheld', 'Geo-Tagged Sync'],
    engagementPath: 'Co-developed with Water Sustainability & Chemistry labs',
    departmentId: 'dept_ch',
    departmentLabel: 'Chemical Engineering',
    relatedSeminarCategory: 'Sustainability & Bio',
  },

  // 4. Campus Life, Student Fests & Makerspaces
  {
    id: 'camp_advitiya',
    lens: 'campus',
    code: 'FEST · Technical',
    title: 'Advitiya — Annual Flagship Tech & Robotics Festival',
    subtitle: '72-Hour Hackathons, Autonomous Drones & Quant Sprints',
    metric: '12,000+ Footfall · 80+ Colleges',
    description: 'Student-run national engineering festival featuring autonomous maze bots, 36-hour AI/FinTech buildathons, aeromodelling airshows, and live tech talks on campus.',
    equipmentOrStack: ['Drone Arena', '24-Hr Hardware Bench', 'Coding & Quant Tracks'],
    engagementPath: 'Open to external student teams, industry problem sponsors & campus clubs',
    departmentId: 'dept_cs',
    departmentLabel: 'Computer Science & Engg.',
    relatedSeminarCategory: 'AI & Computing',
  },
  {
    id: 'camp_tinkerers',
    lens: 'campus',
    code: 'CLUB · 24x7 Makerspace',
    title: 'Tinkerers Lab & Student Formula EV / Rover Squad',
    subtitle: 'Zero-Barrier Fabrication & Autonomous Systems Club',
    metric: '18 Student Hardware Builds/Yr',
    description: 'Student-governed prototyping floor equipped with CNC routers, PCB mills, Prusa 3D farms, and carbon layup bays supporting Formula Student EV and Mars Rover teams.',
    equipmentOrStack: ['5-Axis CNC & Laser Cutter', 'SMD Reflow Bench', 'BLDC Dyno Rig'],
    engagementPath: 'Any undergraduate can walk in, pitch a build BOM, and prototype overnight',
    departmentId: 'dept_me',
    departmentLabel: 'Mechanical Engineering',
    relatedSeminarCategory: 'Hardware & Energy',
  },
  {
    id: 'camp_zeitgeist',
    lens: 'campus',
    code: 'FEST · Culture & Sport',
    title: 'Zeitgeist & Inter-IIT Athletics Complex',
    subtitle: 'North India Cultural Confluence & Olympic-Standard Grounds',
    metric: '150+ Partner Institutions',
    description: 'Brings together theatre, indie concerts, debate unions, and floodlit cricket, football, squash, and athletics facilities along the Satluj riverfront campus.',
    equipmentOrStack: ['Open-Air Amphitheatre', 'Floodlit Sports Arena', 'Fine Arts & Film Studios'],
    engagementPath: 'Fosters cross-campus student leadership, clubs & national meets',
    departmentId: 'dept_hs',
    departmentLabel: 'Humanities & Social Sciences',
  },
  {
    id: 'camp_coding_quant',
    lens: 'campus',
    code: 'SOCIETY · Computing',
    title: 'SoftCom & Algorithmic Trading / Open-Source Guild',
    subtitle: 'ICPC Regionals Prep, Systems Reading Groups & GSoC Mentorship',
    metric: '40+ GSoC & ICPC Selections',
    description: 'Peer-led engineering community running weekly algorithms contests, distributed-systems paper teardowns, and open-source sprints for B.Tech students.',
    equipmentOrStack: ['Weekly Codeforces Sprints', 'Linux Kernel Study Group', 'OSS Mentorship'],
    engagementPath: 'Matches 1st-year students with senior maintainers and research scholars',
    departmentId: 'dept_cs',
    departmentLabel: 'Computer Science & Engg.',
    relatedSeminarCategory: 'AI & Computing',
  },
];

interface SeminarQuestion {
  id: string;
  author: string;
  role: string;
  text: string;
  createdAt: string;
}

interface PhdSeminar {
  id: string;
  title: string;
  speaker: string;
  scholarProgram: string;
  advisor: string;
  department: string;
  category: 'AI & Computing' | 'Hardware & Energy' | 'Sustainability & Bio';
  status: 'Live Now' | 'Upcoming';
  date: string;
  time: string;
  duration: string;
  feeInr: number;
  seatsTotal: number;
  seatsBooked: number;
  abstract: string;
  topics: string[];
  imageUrl?: string;
  speakerImageUrl?: string;
  advisorImageUrl?: string;
  slides: Array<{ title: string; points: string[]; highlight: string }>;
  questions: SeminarQuestion[];
}

const phdSeminars: PhdSeminar[] = [
  {
    id: 'sem_neuromorphic_edge',
    title: 'Spiking Neural Networks & Neuromorphic Edge Inference on Sub-Watt Silicon',
    speaker: 'Raghavendra Kulkarni',
    scholarProgram: 'PhD Candidate · 4th Year',
    advisor: 'Dr. Brajesh Rawat',
    department: 'Artificial Intelligence & EE',
    category: 'AI & Computing',
    status: 'Live Now',
    date: 'Today · Open Session',
    time: '4:30 PM IST',
    duration: '75 min',
    feeInr: 79,
    seatsTotal: 120,
    seatsBooked: 94,
    abstract: 'Walkthrough of event-driven spiking neural hardware architectures built at IIT Ropar for continuous biosignal anomaly detection under 12 mW power envelopes.',
    topics: ['Spiking Neural Nets', 'Quantized SRAM Compute', 'Edge Biosignals'],
    imageUrl: '/src/assets/images/sem_neuromorphic_chip_1796387197603.jpg',
    speakerImageUrl: '/src/assets/images/speaker_raghavendra_1796475111700.jpg',
    advisorImageUrl: '/src/assets/images/advisor_brajesh_1796475152239.jpg',
    slides: [
      {
        title: '01 · Why Von Neumann Bottlenecks Fail Always-On Wearables',
        points: [
          'Continuous ECG/EEG sampling wastes 82% of DRAM energy on sparse background intervals.',
          'Event-driven Leaky Integrate-and-Fire (LIF) neurons trigger computation only on signal delta spikes.',
          'IIT Ropar benchmark achieves 11.4 mW active power on 65nm mixed-signal test tape-out.',
        ],
        highlight: 'Energy Delay Product improved by 6.8x vs. quantized INT8 Cortex-M55 baseline.',
      },
      {
        title: '02 · Hybrid Surrogate-Gradient Training Pipeline',
        points: [
          'Fast-sigmoid surrogate gradients stabilize backpropagation through temporal spike trains.',
          'Latency-aware regularization trims average spike count per inference to 3.2 spikes/neuron.',
          'Zero accuracy loss on MIT-BIH arrhythmia classification (98.4% F1 score).',
        ],
        highlight: 'Open PyTorch + Verilog-A co-simulation harness released for attendees.',
      },
      {
        title: '03 · Silicon Measurements & Live Waveform Telemetry',
        points: [
          'On-chip capacitive crossbar eliminates multiplier trees using charge-redistribution ADC.',
          'Process variation calibration cuts inter-die drift below 1.3% across 0°C–70°C.',
          'Live Q&A demo covering tape-out bring-up lessons for B.Tech/M.Tech researchers.',
        ],
        highlight: 'Key takeaway: co-designing temporal sparsity with analog SRAM yields real silicon gains.',
      },
    ],
    questions: [
      {
        id: 'q_1',
        author: 'Nikhil Verma',
        role: 'B.Tech EE · 3rd Year',
        text: 'How sensitive is the capacitive crossbar to supply voltage droop during burst spikes?',
        createdAt: '12 mins ago',
      },
      {
        id: 'q_2',
        author: 'Shreya Nair',
        role: 'M.Tech AI Scholar',
        text: 'Will the surrogate-gradient training scripts work with custom 1D IMU datasets?',
        createdAt: '5 mins ago',
      },
    ],
  },
  {
    id: 'sem_agrisensing_awadh',
    title: 'Low-Power LoRaWAN Soil & Microclimate Mesh Deployment in Punjab Watersheds',
    speaker: 'Meenakshi Choudhary',
    scholarProgram: 'PhD Scholar · iHub AWaDH',
    advisor: 'Dr. Sudeepta Mishra',
    department: 'Computer Science & Engineering',
    category: 'Sustainability & Bio',
    status: 'Live Now',
    date: 'Today · Open Colloquium',
    time: '6:00 PM IST',
    duration: '60 min',
    feeInr: 49,
    seatsTotal: 150,
    seatsBooked: 118,
    abstract: 'Field telemetry lessons from 140+ solar sensor nodes monitoring soil moisture, groundwater salinity, and frost alerts across Rupnagar and Malwa farms.',
    topics: ['LoRaWAN Mesh', 'TinyML Calibration', 'Smart Agriculture'],
    imageUrl: '/src/assets/images/sem_lorawan_watershed_1796387198002.jpg',
    speakerImageUrl: '/src/assets/images/speaker_meenakshi_1796475111662.jpg',
    advisorImageUrl: '/src/assets/images/advisor_sudeepta_1796475153424.jpg',
    slides: [
      {
        title: '01 · Field Architecture Across Fragmented Farmland',
        points: [
          'Sub-GHz LoRa nodes achieve 4.2 km line-of-sight range with 18-month LiFePO4 battery autonomy.',
          'Capacitive dielectric probes calibrated against gravimetric lab cores across alluvial & sandy loams.',
          'Edge packet deduplication reduces gateway airtime congestion by 44%.',
        ],
        highlight: 'Saves 22–28% irrigation water during wheat & paddy critical growth stages.',
      },
      {
        title: '02 · Drift-Resilient TinyML Soil Moisture Inversion',
        points: [
          'On-node temperature & EC compensation corrects sensor drift without cloud round-trips.',
          'Lightweight 14 KB decision-forest model runs on STM32WL microcontroller.',
          'Automated alerts delivered via vernacular IVR and farmer telemetry dashboards.',
        ],
        highlight: 'RMSE maintained under 2.4% volumetric water content across 9 monsoon months.',
      },
      {
        title: '03 · Scaling from Lab Prototype to Farmer Co-ops',
        points: [
          'IP67 weatherproofing failures & rodent cable shielding lessons from real field seasons.',
          'How undergraduate interns can contribute firmware, PCB revisions, or spatial analytics.',
        ],
        highlight: 'Includes bill-of-materials breakdown (under ₹2,850 per field node at volume).',
      },
    ],
    questions: [
      {
        id: 'q_3',
        author: 'Karanbir Singh',
        role: 'External Attendee · AgriTech',
        text: 'How do you handle node firmware OTA updates when nodes sleep 99% of the duty cycle?',
        createdAt: '18 mins ago',
      },
    ],
  },
  {
    id: 'sem_indic_asr',
    title: 'Zero-Shot Code-Switched Speech Recognition for Punjabi-Hindi-English Classrooms',
    speaker: 'Arjunpreet Kaur',
    scholarProgram: 'PMRF PhD Fellow · 3rd Year',
    advisor: 'Dr. Anusha Prakash',
    department: 'Artificial Intelligence',
    category: 'AI & Computing',
    status: 'Upcoming',
    date: 'Sat, 19 Apr',
    time: '11:00 AM IST',
    duration: '70 min',
    feeInr: 99,
    seatsTotal: 100,
    seatsBooked: 68,
    abstract: 'Adapter-based Conformer architectures and synthetic acoustic mixing techniques enabling accurate live lecture transcription when speakers switch mid-sentence.',
    topics: ['Code-Switched ASR', 'Conformer Adapters', 'Indic Speech'],
    imageUrl: '/src/assets/images/sem_speech_acoustics_1796387199245.jpg',
    speakerImageUrl: '/src/assets/images/speaker_arjunpreet_1796475111298.jpg',
    advisorImageUrl: '/src/assets/images/advisor_anusha_1796475154261.jpg',
    slides: [
      {
        title: '01 · Anatomy of Technical Code-Switching in Indian STEM Lectures',
        points: [
          '37% of utterances combine Punjabi/Hindi syntax frames with English technical nouns.',
          'Standard Whisper checkpoints hallucinate phonetically similar English words on domain terms.',
          'Curated 180-hour IIT Ropar classroom corpus across CSE, EE, and Physics lectures.',
        ],
        highlight: 'Relative Word Error Rate drops by 31.4% on unseen engineering terminology.',
      },
      {
        title: '02 · Modular Language-Pair LoRA Adapters & CTC Fusion',
        points: [
          'Freeze shared acoustic encoder and swap 4.2M-param script-agnostic phonemic adapters.',
          'Sub-word BPE lattice rescoring aligns Gurmukhi, Devanagari, and Latin technical tokens.',
        ],
        highlight: 'Real-time factor 0.14x on a single consumer T4 GPU for live classroom captioning.',
      },
    ],
    questions: [],
  },
  {
    id: 'sem_hydrogen_pem',
    title: 'Non-Precious Electrocatalysts for High-Current Green Hydrogen PEM Electrolyzers',
    speaker: 'Siddharth Deshmukh',
    scholarProgram: 'PhD Scholar · 5th Year',
    advisor: 'Chemical Catalysis Group',
    department: 'Chemical Engineering',
    category: 'Sustainability & Bio',
    status: 'Upcoming',
    date: 'Sun, 20 Apr',
    time: '5:00 PM IST',
    duration: '60 min',
    feeInr: 69,
    seatsTotal: 90,
    seatsBooked: 52,
    abstract: 'Reducing iridium loading by 78% using hierarchically porous Cobalt-Tungsten oxide anodes validated over 500-hour industrial durability runs.',
    topics: ['Green Hydrogen', 'PEM Electrolysis', 'Catalyst Design'],
    imageUrl: '/src/assets/images/sem_green_hydrogen_1796387199062.jpg',
    speakerImageUrl: '/src/assets/images/speaker_siddharth_1796475112816.jpg',
    advisorImageUrl: '/src/assets/images/advisor_catalysis_1796475154278.jpg',
    slides: [
      {
        title: '01 · Breaking the Iridium Bottleneck in India Green Hydrogen Targets',
        points: [
          'Iridium scarcity caps global PEM electrolyzer gigawatt scaling.',
          'Porous Co-W-O nanosheet scaffolds maximize active triple-phase boundary area.',
        ],
        highlight: '1.78 V at 2 A/cm² sustained with < 8 µV/hr degradation over 500 hours.',
      },
      {
        title: '02 · Operando Impedance & Scale-Up Cell Architecture',
        points: [
          'Distribution of relaxation times (DRT) separates ohmic membrane loss from charge-transfer resistance.',
          '25 cm² single-cell stack fabrication workflow at IIT Ropar energy lab.',
        ],
        highlight: 'Pathway to cutting stack catalyst CAPEX by ~42% for decentralized solar-H2.',
      },
    ],
    questions: [],
  },
  {
    id: 'sem_dist_llm_sys',
    title: 'Disaggregated KV-Cache Scheduling for Multi-Tenant LLM Serving Clusters',
    speaker: 'Devansh Agarwal',
    scholarProgram: 'PhD Scholar · Systems Lab',
    advisor: 'Dr. Nitin Auluck',
    department: 'Computer Science & Engineering',
    category: 'AI & Computing',
    status: 'Upcoming',
    date: 'Tue, 22 Apr',
    time: '7:00 PM IST',
    duration: '75 min',
    feeInr: 129,
    seatsTotal: 140,
    seatsBooked: 109,
    abstract: 'Eliminating prefill-decode interference in heterogeneous GPU pools via RDMA-aware KV block migration and deadline-driven batching.',
    topics: ['LLM Inference Systems', 'KV-Cache Scheduling', 'Distributed GPU'],
    imageUrl: '/src/assets/images/sem_llm_gpu_cluster_1796387199333.jpg',
    speakerImageUrl: '/src/assets/images/speaker_devansh_1796475112813.jpg',
    advisorImageUrl: '/src/assets/images/advisor_nitin_1796475154762.jpg',
    slides: [
      {
        title: '01 · Why Co-Located Prefill & Decode Tanks Tail Latency',
        points: [
          'Long-context prefill bursts spike decode P99 time-per-output-token (TPOT) by 4.5x.',
          'Separating compute-bound prefill from bandwidth-bound decode restores SLO predictability.',
        ],
        highlight: '2.3x higher goodput under strict 35 ms TPOT SLA on mixed 8K–32K prompts.',
      },
      {
        title: '02 · Predictive KV Block Placement & Elastic Pool Sizing',
        points: [
          'Prefix-tree locality hashing avoids redundant PCIe/NVLink transfers on agent workloads.',
          'Open simulator and trace replay toolkit shared with registered seminar attendees.',
        ],
        highlight: 'Practical systems engineering blueprint relevant for infra & ML systems roles.',
      },
    ],
    questions: [],
  },
  {
    id: 'sem_riscv_fault',
    title: 'Hardware-Assisted Side-Channel & Fault Attack Countermeasures on RISC-V SoCs',
    speaker: 'Tanvi Joshi',
    scholarProgram: 'PhD Scholar · Secure Silicon Lab',
    advisor: 'Hardware Security Group',
    department: 'Electrical Engineering',
    category: 'Hardware & Energy',
    status: 'Upcoming',
    date: 'Thu, 24 Apr',
    time: '5:30 PM IST',
    duration: '65 min',
    feeInr: 149,
    seatsTotal: 80,
    seatsBooked: 47,
    abstract: 'Masked AES-GCM co-processors and dual-rail pipeline redundancy synthesized on FPGA and ASIC flows to defeat laser & clock-glitch fault injection.',
    topics: ['RISC-V Security', 'Fault Injection', 'FPGA Prototyping'],
    imageUrl: '/src/assets/images/sem_riscv_fpga_security_1796387200653.jpg',
    speakerImageUrl: '/src/assets/images/speaker_tanvi_1796475112718.jpg',
    advisorImageUrl: '/src/assets/images/advisor_hwsec_1796475155197.jpg',
    slides: [
      {
        title: '01 · Threat Model: Voltage Glitching & EM Probe Leakage on Edge SoCs',
        points: [
          'Low-cost Crowbar MOSFET glitchers recover AES keys in < 400 traces on unprotected cores.',
          'Instruction-skip faults bypass secure boot signature verification.',
        ],
        highlight: 'Demonstrated on Basys/Artix-7 FPGA testbench at IIT Ropar.',
      },
      {
        title: '02 · Lightweight Threshold Implementation & Pipeline Parity Guards',
        points: [
          'First-order domain-oriented masking adds only 14% LUT overhead.',
          'Cycle-accurate fault traps halt key readout within 1 clock cycle of anomaly detection.',
        ],
        highlight: 'Passed 100,000-trace TVLA t-test leakage threshold (< 4.5).',
      },
    ],
    questions: [],
  },
];

const seminarRegistrations = new Map<
  string,
  {
    seminarId: string;
    attendeeName: string;
    attendeeEmail: string;
    feeInr: number;
    paymentMethod: string;
    paymentReference: string;
    transactionId: string;
    entryPassCode: string;
    paidAt: string;
  }
>();

let seminarDirectoryPictureUrl = '/src/assets/images/phd_seminar_auditorium_1796381184864.jpg';

function validateSeminarImageUrl(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const val = String(raw ?? '').trim();
  if (!val) return { ok: true, value: '' };
  if (val.length > 4_500_000) {
    return { ok: false, error: 'Image is too large. Please upload a smaller photo (under 3 MB).' };
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(val)) {
    return { ok: true, value: val };
  }
  if (/^\/src\/assets\/[A-Za-z0-9_./-]+$/i.test(val)) {
    return { ok: true, value: val };
  }
  if (/^https?:\/\/[^\s"'<>]+$/i.test(val)) {
    return { ok: true, value: val };
  }
  return { ok: false, error: 'Please upload a valid image file (PNG, JPG, WebP, GIF) or provide an http(s) image URL.' };
}

// Pre-seed a random accepted professor target for the default guest student so MINE opens unlocked.
const eligibleProfessors = Object.values(appData.professors).filter(
  (p: any) => p && p.id && Array.isArray(p.companies) && p.companies.length > 0
);
if (eligibleProfessors.length > 0) {
  const randomProf = eligibleProfessors[Math.floor(Math.random() * eligibleProfessors.length)];
  const branchName = appData.branches[randomProf.branch]?.name || randomProf.branch || 'Engineering';
  const defaultEmail = 'student@iitrpr.ac.in';
  guestLocks.set(defaultEmail, {
    targetProfessorId: String(randomProf.id),
    targetProfessorName: String(randomProf.name || randomProf.id),
    branchName: String(branchName),
    lockedAt: new Date().toISOString(),
  });
  internshipRequests.set(`${defaultEmail}::${randomProf.id}`, {
    email: defaultEmail,
    professorId: String(randomProf.id),
    professorName: String(randomProf.name || randomProf.id),
    branchName: String(branchName),
    message: 'Excited to collaborate on ongoing research and engineering projects.',
    resumeName: 'student_resume.pdf',
    resumeLink: '',
    createdAt: Date.now() - 30000,
    stage: 'accepted',
  });
}

// --- SVG Avatar / Logo / Minimal PDF Generators for Missing Static Assets ---
function buildAvatarSvg(rawName: string): string {
  const clean = decodeURIComponent(rawName).replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim() || 'CB';
  const words = clean.split(/\s+/).filter(Boolean);
  const initials = words.length >= 2
    ? (words[0][0] + words[words.length - 1][0]).toUpperCase()
    : clean.slice(0, 2).toUpperCase();
  let hash = 0;
  for (let i = 0; i < clean.length; i++) hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  const palettes = [
    ['#4f46e5', '#7c3aed'],
    ['#0284c7', '#0ea5a4'],
    ['#2563eb', '#6366f1'],
    ['#059669', '#0d9488'],
    ['#9333ea', '#db2777'],
    ['#d97706', '#ea580c'],
  ];
  const [c1, c2] = palettes[hash % palettes.length];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${c1}"/>
      <stop offset="100%" stop-color="${c2}"/>
    </linearGradient>
  </defs>
  <rect width="240" height="240" rx="28" fill="url(#g)"/>
  <circle cx="120" cy="94" r="38" fill="rgba(255,255,255,0.22)"/>
  <path d="M52 210c8-40 36-60 68-60s60 20 68 60" fill="rgba(255,255,255,0.22)"/>
  <text x="120" y="132" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="68" font-weight="700" fill="#ffffff">${initials}</text>
</svg>`;
}

function buildMinimalPdf(title: string): Buffer {
  const safeTitle = title.replace(/[()\\]/g, '');
  const content = `BT /F1 18 Tf 50 740 Td (GATE Preparation Resource: ${safeTitle}) Tj 0 -30 Td /F1 12 Tf (IIT Ropar Career Booster - Assumed Reference Document) Tj 0 -24 Td (1. Core Concepts and Fundamental Theory) Tj 0 -20 Td (2. Engineering Mathematics & General Aptitude) Tj 0 -20 Td (3. Solved Previous Year Questions and Analysis) Tj 0 -20 Td (4. Recommended Standard Textbooks and Mock Practice) Tj ET`;
  const objs = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${Buffer.byteLength(content)} >> stream\n${content}\nendstream endobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objs) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += obj;
  }
  const xrefStart = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
  return Buffer.from(pdf, 'utf-8');
}

// --- Assumed Google CSE Data (used when GOOGLE_CSE_KEY_<SECTION> is not set) ---
function getAssumedGoogleCseItems(section: string, q: string) {
  const nowIso = new Date().toISOString();
  const cleanQ = q.replace(/site:\S+/gi, '').replace(/["()]/g, '').replace(/\b(OR|AND)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const topic = cleanQ.split(' ').slice(0, 4).join(' ') || 'Engineering';

  if (section === 'NEWS') {
    return [
      {
        title: `AI & Semiconductors Drive 2026 Campus Engineering Hiring Surge`,
        link: 'https://techcrunch.com/category/artificial-intelligence/',
        displayLink: 'techcrunch.com',
        snippet: `Major tech firms expand R&D teams across India in ${topic}, cloud infrastructure, and edge AI systems with strong demand for IIT graduates.`,
        pagemap: { metatags: [{ 'article:published_time': nowIso }] },
      },
      {
        title: `Open-Source Developer Tools & Cloud Native Benchmarks Update`,
        link: 'https://github.blog/engineering/',
        displayLink: 'github.blog',
        snippet: `Engineering teams adopt faster TypeScript toolchains, distributed caching, and automated evaluation pipelines for production LLM workflows.`,
        pagemap: { metatags: [{ 'article:published_time': new Date(Date.now() - 3600000).toISOString() }] },
      },
      {
        title: `India DeepTech & Clean Energy Startups Raise Series B Rounds`,
        link: 'https://economictimes.indiatimes.com/tech',
        displayLink: 'economictimes.indiatimes.com',
        snippet: `Hardware, robotics, and sustainable energy labs announce new summer research fellowships and industry-academia partnerships.`,
        pagemap: { metatags: [{ 'article:published_time': new Date(Date.now() - 7200000).toISOString() }] },
      },
      {
        title: `Next-Gen VLSI & Embedded Systems Verification Workflows`,
        link: 'https://spectrum.ieee.org/topic/semiconductors/',
        displayLink: 'spectrum.ieee.org',
        snippet: `Design automation companies release new silicon verification benchmarks and RISC-V reference cores for university research labs.`,
        pagemap: { metatags: [{ 'article:published_time': new Date(Date.now() - 14400000).toISOString() }] },
      },
    ];
  }

  if (section === 'ALUMNI') {
    const company = cleanQ.replace(/IIT Ropar|Indian Institute of Technology Ropar/gi, '').trim() || 'Tech';
    return [
      {
        title: `Rohan Sharma - Senior Software Engineer at ${company} | LinkedIn`,
        link: 'https://www.linkedin.com/in/rohan-sharma-iitrpr',
        displayLink: 'linkedin.com',
        snippet: `IIT Ropar CSE '21 alumnus working on distributed backend systems and applied ML infrastructure at ${company}. Happy to mentor students for internships.`,
      },
      {
        title: `Ananya Gupta - Research Scientist at ${company} | LinkedIn`,
        link: 'https://www.linkedin.com/in/ananya-gupta-iitrpr',
        displayLink: 'linkedin.com',
        snippet: `B.Tech Electrical Engineering, Indian Institute of Technology Ropar. Currently leading perception & optimization models at ${company}.`,
      },
      {
        title: `Vikramaditya Nair - Product & Systems Lead at ${company} | LinkedIn`,
        link: 'https://www.linkedin.com/in/vikramaditya-nair-iitrpr',
        displayLink: 'linkedin.com',
        snippet: `IIT Ropar Mechanical & AI minor alumnus. Previously research intern in robotics; now building core platform tooling at ${company}.`,
      },
      {
        title: `Sneha Kulkarni - Data & ML Engineer at ${company} | LinkedIn`,
        link: 'https://www.linkedin.com/in/sneha-kulkarni-iitrpr',
        displayLink: 'linkedin.com',
        snippet: `Graduated from IIT Ropar '23. Working on scalable evaluation pipelines and real-time analytics at ${company}.`,
      },
    ];
  }

  if (section === 'PROJECTS' || section === 'GITHUB') {
    const slug = (topic || 'project').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'core-engine';
    return [
      {
        title: `iitrpr-research/${slug}-benchmark`,
        link: `https://github.com/iitrpr-research/${slug}-benchmark`,
        displayLink: 'github.com',
        snippet: `Reference implementation and reproducible benchmarks for ${topic}, featuring modular TypeScript/Python pipelines and evaluation scripts.`,
      },
      {
        title: `open-labs/${slug}-kit`,
        link: `https://github.com/open-labs/${slug}-kit`,
        displayLink: 'github.com',
        snippet: `Production-ready starter architecture for ${topic} projects with automated tests, telemetry, and dataset loaders.`,
      },
      {
        title: `dev-collective/${slug}-studio`,
        link: `https://github.com/dev-collective/${slug}-studio`,
        displayLink: 'github.com',
        snippet: `Interactive explorer and simulation toolkit inspired by ${topic} research workflows.`,
      },
    ];
  }

  if (section === 'LINKEDIN') {
    return [
      {
        title: `Aarav Mehta - Finalist (${topic}) | LinkedIn`,
        link: 'https://www.linkedin.com/in/aarav-mehta-dev',
        displayLink: 'linkedin.com',
        snippet: `National Finalist in ${topic} Hackathon. Built an end-to-end real-time triage and analytics prototype in 36 hours.`,
      },
      {
        title: `Priya Nair - Winner (${topic}) | LinkedIn`,
        link: 'https://www.linkedin.com/in/priya-nair-ml',
        displayLink: 'linkedin.com',
        snippet: `1st Rank winner at ${topic}. Led backend architecture and AI grounding pipeline.`,
      },
    ];
  }

  // Default: ANNOUNCEMENTS
  return [
    {
      title: `Summer Research & Engineering Internship Programme 2026 — Applications Open`,
      link: 'https://careers.google.com/students/',
      displayLink: 'careers.google.com',
      snippet: `Hiring 2026 B.Tech/M.Tech interns across Software Engineering, AI Research, and Systems. Apply with CV and academic transcript.`,
      pagemap: { metatags: [{ 'article:published_time': nowIso }], JobPosting: [{}] },
    },
    {
      title: `Graduate Engineer Trainee & Early Talent Drive 2026`,
      link: 'https://careers.microsoft.com/students/us/en',
      displayLink: 'careers.microsoft.com',
      snippet: `Off-campus and university internship hiring open for CSE, EE, AI, and ME students focusing on cloud, silicon, and applied ML.`,
      pagemap: { metatags: [{ 'article:published_time': new Date(Date.now() - 5400000).toISOString() }], JobPosting: [{}] },
    },
    {
      title: `National Semiconductor & Embedded Systems Fellowship 2026`,
      link: 'https://jobs.intel.com/en/students',
      displayLink: 'jobs.intel.com',
      snippet: `Seeking interns for RTL design, verification, power electronics, and hardware-software co-design teams.`,
      pagemap: { metatags: [{ 'article:published_time': new Date(Date.now() - 10800000).toISOString() }], JobPosting: [{}] },
    },
    {
      title: `Quant & Scientific Computing Analyst Internship 2026`,
      link: 'https://www.goldmansachs.com/careers/students/',
      displayLink: 'goldmansachs.com',
      snippet: `Open roles for Mathematics, Computing, and Engineering undergraduates interested in stochastic modeling and low-latency systems.`,
      pagemap: { metatags: [{ 'article:published_time': new Date(Date.now() - 21600000).toISOString() }], JobPosting: [{}] },
    },
  ];
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // --- API Routes ---

  app.get('/api/mock-data', (_req: Request, res: Response) => {
    res.json(appData);
  });

  app.post('/api/datas/update', (req: Request, res: Response) => {
    const body = req.body || {};
    const id = String(body.id || body._id || `prof_custom_${Date.now()}`);
    const branchId = String(body.branch || `branch_${Date.now()}`);
    if (body.branchName && !appData.branches[branchId]) {
      appData.branches[branchId] = {
        id: branchId,
        name: String(body.branchName),
        departmentId: body.departmentId || 'dept_cs',
      };
      const dept = appData.departments.find((d) => d.id === body.departmentId);
      if (dept && !dept.branches.includes(branchId)) {
        dept.branches.push(branchId);
      }
    }
    const existing = appData.professors[id] || {};
    const saved = { ...existing, ...body, id, branch: branchId };
    delete saved._id;
    appData.professors[id] = saved;
    res.json(saved);
  });

  app.delete('/api/professors/:id', (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    delete appData.professors[id];
    res.json({ ok: true, id });
  });

  app.delete('/api/departments/:id', (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    appData.departments = appData.departments.filter((d) => d.id !== id);
    for (const [k, p] of Object.entries(appData.professors)) {
      if (p.departmentId === id) delete appData.professors[k];
    }
    res.json({ ok: true, id });
  });

  app.post('/api/admin/login', (req: Request, res: Response) => {
    const { email, password } = req.body || {};
    const expectedEmail = process.env.ADMIN_EMAIL;
    const expectedPass = process.env.ADMIN_PASSWORD;
    if (expectedEmail && expectedPass) {
      if (email === expectedEmail && password === expectedPass) {
        res.json({ ok: true, token: 'local-admin-session-token' });
        return;
      }
      res.status(401).json({ ok: false, error: 'Invalid credentials' });
      return;
    }
    if ((email === '123' || email === 'admin' || String(email).includes('admin')) && (password === '123' || password === 'admin123')) {
      res.json({ ok: true, token: 'local-admin-session-token' });
      return;
    }
    res.status(401).json({ ok: false, error: 'Invalid credentials' });
  });

  app.post('/api/public-register', (req: Request, res: Response) => {
    res.json({ ok: true, user: { name: req.body?.name, email: req.body?.email } });
  });

  app.get('/api/me', (_req: Request, res: Response) => {
    res.json({ ok: true, user: null });
  });

  app.post('/api/logout', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/track-visit', (req: Request, res: Response) => {
    const name = String(req.body?.name || 'Guest').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    let existing = visitors.find((v) => v.email === email && email);
    if (!existing) {
      existing = {
        id: `v_${Date.now()}`,
        name,
        email: email || `guest_${Date.now()}@iitrpr.ac.in`,
        role: 'Student at IIT ROPAR',
        location: 'IIT Ropar, India',
        created_at: new Date().toISOString(),
      };
      visitors.unshift(existing);
    }
    res.json({ ok: true, count: visitors.length, visitor: existing });
  });

  app.get('/api/visitors', (_req: Request, res: Response) => {
    res.json({ ok: true, visitors });
  });

  app.get('/api/guest-lock', (req: Request, res: Response) => {
    const email = String(req.query.email || '').trim().toLowerCase();
    const lock = guestLocks.get(email) || null;
    res.json({ ok: true, data: lock });
  });

  app.post('/api/guest-lock', (req: Request, res: Response) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const targetProfessorId = String(req.body?.targetProfessorId || '').trim();
    if (!email || !targetProfessorId) {
      res.status(400).json({ error: 'Missing email or targetProfessorId' });
      return;
    }
    const lock = {
      targetProfessorId,
      targetProfessorName: String(req.body?.targetProfessorName || ''),
      branchName: String(req.body?.branchName || ''),
      lockedAt: new Date().toISOString(),
    };
    guestLocks.set(email, lock);
    res.json({ ok: true, lock });
  });

  app.post('/api/internship/resume', (req: Request, res: Response) => {
    req.resume();
    req.on('end', () => {
      res.json({
        resumePath: `/uploads/resume_${Date.now()}.pdf`,
        resumeName: 'student_resume.pdf',
      });
    });
  });

  app.post('/api/internship/request', (req: Request, res: Response) => {
    const email = String(req.body?.userEmail || 'student@iitrpr.ac.in').trim().toLowerCase();
    const professorId = String(req.body?.professorId || '').trim();
    const key = `${email}::${professorId}`;
    internshipRequests.set(key, {
      email,
      professorId,
      professorName: String(req.body?.professorName || ''),
      branchName: String(req.body?.branchName || ''),
      message: String(req.body?.message || ''),
      resumeName: String(req.body?.resumeName || ''),
      resumeLink: String(req.body?.resumeLink || ''),
      createdAt: Date.now(),
      stage: 'submitted',
    });
    res.json({ ok: true, emailMode: 'local', stage: 'submitted' });
  });

  app.get('/api/internship/status', (req: Request, res: Response) => {
    const email = String(req.query.email || 'student@iitrpr.ac.in').trim().toLowerCase();
    const professorId = String(req.query.professorId || '').trim();
    const key = `${email}::${professorId}`;
    const entry = internshipRequests.get(key);
    if (!entry) {
      res.json({ ok: true, found: false, stage: 'none' });
      return;
    }
    const elapsedMs = Date.now() - entry.createdAt;
    if (entry.stage !== 'declined') {
      if (elapsedMs > 10000) entry.stage = 'accepted';
      else if (elapsedMs > 4000) entry.stage = 'under_review';
    }
    res.json({ ok: true, found: true, stage: entry.stage });
  });

  app.post('/api/interview/select', (req: Request, res: Response) => {
    lastInterviewSelection = req.body || {};
    res.json({ ok: true, selection: lastInterviewSelection });
  });

  app.post('/api/interview/start', (req: Request, res: Response) => {
    const id = `iv_${Date.now()}`;
    interviewSessions.set(id, { id, createdAt: Date.now(), payload: req.body || {} });
    res.json({ ok: true, session_id: id });
  });

  app.get('/api/interview/status/:id', (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    const sess = interviewSessions.get(id);
    if (!sess) {
      res.status(404).json({ error: 'Interview session not found' });
      return;
    }
    const ready = Date.now() - sess.createdAt > 5000;
    res.json({ ok: true, session_id: id, status: ready ? 'ready' : 'preparing' });
  });

  // --- IIT Ropar Public Showcase & Paid PhD Seminar Endpoints ---

  app.get('/api/public/iit-ropar', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      items: IIT_ROPAR_SHOWCASE_ITEMS,
    });
  });

  app.get('/api/seminars', (req: Request, res: Response) => {
    const email = String(req.query.email || '').trim().toLowerCase();
    const list = phdSeminars.map((s) => {
      const reg = email ? seminarRegistrations.get(`${email}::${s.id}`) || null : null;
      return {
        id: s.id,
        title: s.title,
        speaker: s.speaker,
        scholarProgram: s.scholarProgram,
        advisor: s.advisor,
        department: s.department,
        category: s.category,
        status: s.status,
        date: s.date,
        time: s.time,
        duration: s.duration,
        feeInr: s.feeInr,
        seatsTotal: s.seatsTotal,
        seatsBooked: s.seatsBooked,
        abstract: s.abstract,
        topics: s.topics,
        imageUrl: s.imageUrl || '',
        speakerImageUrl: s.speakerImageUrl || '',
        advisorImageUrl: s.advisorImageUrl || '',
        registered: Boolean(reg),
        registration: reg,
        slides: reg ? s.slides : [],
        questions: s.questions,
      };
    });
    res.json({ ok: true, seminars: list, directoryPictureUrl: seminarDirectoryPictureUrl });
  });

  app.put('/api/seminars/directory-picture', (req: Request, res: Response) => {
    const parsed = validateSeminarImageUrl(req.body?.imageUrl);
    if ('error' in parsed) {
      res.status(400).json({ ok: false, error: parsed.error });
      return;
    }
    seminarDirectoryPictureUrl = parsed.value;
    res.json({ ok: true, directoryPictureUrl: seminarDirectoryPictureUrl });
  });

  app.put('/api/seminars/:id/picture', (req: Request, res: Response) => {
    const seminarId = String(req.params.id || '').trim();
    const seminar = phdSeminars.find((s) => s.id === seminarId);
    if (!seminar) {
      res.status(404).json({ ok: false, error: 'Seminar not found' });
      return;
    }
    const rawTarget = String(req.body?.target || 'cover').trim().toLowerCase();
    const target: 'cover' | 'speaker' | 'advisor' =
      rawTarget === 'speaker' ? 'speaker' : rawTarget === 'advisor' ? 'advisor' : 'cover';

    const parsed = validateSeminarImageUrl(req.body?.imageUrl);
    if ('error' in parsed) {
      res.status(400).json({ ok: false, error: parsed.error });
      return;
    }

    if (target === 'speaker') {
      seminar.speakerImageUrl = parsed.value || undefined;
    } else if (target === 'advisor') {
      seminar.advisorImageUrl = parsed.value || undefined;
    } else {
      seminar.imageUrl = parsed.value || undefined;
    }

    res.json({
      ok: true,
      seminarId: seminar.id,
      target,
      imageUrl: seminar.imageUrl || '',
      speakerImageUrl: seminar.speakerImageUrl || '',
      advisorImageUrl: seminar.advisorImageUrl || '',
    });
  });

  app.post('/api/seminars/:id/pay', (req: Request, res: Response) => {
    const seminarId = String(req.params.id || '').trim();
    const seminar = phdSeminars.find((s) => s.id === seminarId);
    if (!seminar) {
      res.status(404).json({ ok: false, error: 'Seminar not found' });
      return;
    }

    const attendeeName = String(req.body?.attendeeName || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 120);
    const attendeeEmail = String(req.body?.attendeeEmail || '').trim().toLowerCase().slice(0, 160);
    const paymentMethod = String(req.body?.paymentMethod || '').trim().toLowerCase();
    const paymentReference = String(req.body?.paymentReference || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 80);

    if (!attendeeName || attendeeName.length < 2) {
      res.status(400).json({ ok: false, error: 'Please enter a valid attendee full name.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(attendeeEmail)) {
      res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
      return;
    }
    const allowedMethods = new Set(['upi', 'card', 'netbanking']);
    if (!allowedMethods.has(paymentMethod)) {
      res.status(400).json({ ok: false, error: 'Unsupported payment method selected.' });
      return;
    }
    if (!paymentReference || paymentReference.length < 3) {
      res.status(400).json({ ok: false, error: 'Please enter a valid payment reference (e.g. UPI ID or holder/bank label).' });
      return;
    }

    const regKey = `${attendeeEmail}::${seminar.id}`;
    let registration = seminarRegistrations.get(regKey);
    if (!registration) {
      if (seminar.seatsBooked >= seminar.seatsTotal) {
        res.status(409).json({ ok: false, error: 'This seminar is currently at capacity.' });
        return;
      }
      const randHex = crypto.randomBytes(3).toString('hex').toUpperCase();
      registration = {
        seminarId: seminar.id,
        attendeeName,
        attendeeEmail,
        feeInr: seminar.feeInr, // Always enforce server-side seminar fee
        paymentMethod,
        paymentReference,
        transactionId: `TXN-IITRPR-${Date.now().toString().slice(-6)}-${randHex}`,
        entryPassCode: `SEM-${seminar.id.slice(4, 8).toUpperCase()}-${randHex}`,
        paidAt: new Date().toISOString(),
      };
      seminarRegistrations.set(regKey, registration);
      seminar.seatsBooked += 1;
    }

    res.json({
      ok: true,
      registration,
      seminar: {
        ...seminar,
        registered: true,
        registration,
      },
    });
  });

  app.post('/api/seminars/:id/question', (req: Request, res: Response) => {
    const seminarId = String(req.params.id || '').trim();
    const seminar = phdSeminars.find((s) => s.id === seminarId);
    if (!seminar) {
      res.status(404).json({ ok: false, error: 'Seminar not found' });
      return;
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    const regKey = `${email}::${seminar.id}`;
    const reg = seminarRegistrations.get(regKey);
    if (!reg) {
      res.status(403).json({ ok: false, error: 'Register and pay the nominal seminar fee to post live questions.' });
      return;
    }

    const text = String(req.body?.text || '').replace(/[\u0000-\u001F\u007F]/g, ' ').trim();
    if (text.length < 4 || text.length > 400) {
      res.status(400).json({ ok: false, error: 'Question must be between 4 and 400 characters.' });
      return;
    }

    const q: SeminarQuestion = {
      id: `q_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      author: reg.attendeeName,
      role: 'Verified Online Attendee',
      text,
      createdAt: 'Just now',
    };
    seminar.questions.unshift(q);
    res.json({ ok: true, question: q, questions: seminar.questions });
  });

  // --- Real Gemini AI Endpoints (@google/genai, server-side only) ---

  app.post('/api/ai/chat', async (req: Request, res: Response) => {
    try {
      const conversationId = String(req.body?.conversationId || 'default');
      const message = String(req.body?.message || '').trim();
      if (!message) {
        res.status(400).json({ error: 'Missing message' });
        return;
      }
      const ai = getGeminiClient();
      let chat = chatSessions.get(conversationId);
      if (!chat) {
        chat = ai.chats.create({
          model: MODEL_ID,
          config: {
            systemInstruction:
              'You are the Career Booster Advisor for IIT Ropar students. Give concise, practical, actionable guidance on internships, professor outreach, resumes, GATE preparation, coding interviews, and career strategy.',
          },
        });
        chatSessions.set(conversationId, chat);
      }
      const response = await chat.sendMessage({ message });
      res.json({ content: response.text ?? '' });
    } catch (err: any) {
      console.error('/api/ai/chat error:', err);
      res.status(500).json({ error: err?.message || 'Gemini chat failed' });
    }
  });

  app.post('/api/ai/repo', async (req: Request, res: Response) => {
    try {
      const url = String(req.body?.url || '').trim();
      if (!url) {
        res.status(400).json({ error: 'Missing GitHub repository URL' });
        return;
      }

      const parsed = new URL(url);
      const parts = parsed.pathname.split('/').filter(Boolean);
      const owner = parts[0] || '';
      const repo = (parts[1] || '').replace(/\.git$/i, '');

      let repoContext = `Repository URL: ${url}\nOwner: ${owner}\nRepo: ${repo}`;
      try {
        const metaRes = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, {
          headers: { 'User-Agent': 'career-booster-app' },
        });
        if (metaRes.ok) {
          const meta: any = await metaRes.json();
          repoContext += `\nDescription: ${meta.description || 'N/A'}\nLanguage: ${meta.language || 'N/A'}\nStars: ${meta.stargazers_count ?? 0}\nTopics: ${(meta.topics || []).join(', ')}`;
        }
        const readmeRes = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/readme`, {
          headers: { 'User-Agent': 'career-booster-app', Accept: 'application/vnd.github.raw+json' },
        });
        if (readmeRes.ok) {
          const readmeText = await readmeRes.text();
          repoContext += `\n\nREADME Excerpt:\n${readmeText.slice(0, 6000)}`;
        }
      } catch {
        // Proceed with URL context if GitHub API rate limits
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: `Analyze this GitHub repository for an engineering student preparing for hackathons and internships. Provide:\n1. Project Summary\n2. Tech Stack & Architecture\n3. Key Highlights for Resume/Portfolio\n4. Quick Execution & Contribution Ideas\n\n${repoContext}`,
      });
      res.json({ content: response.text ?? '' });
    } catch (err: any) {
      console.error('/api/ai/repo error:', err);
      res.status(500).json({ error: err?.message || 'Repository analysis failed' });
    }
  });

  app.post('/api/ai/search', async (req: Request, res: Response) => {
    try {
      const query = String(req.body?.query || '').trim();
      const context = req.body?.context || {};
      if (!query) {
        res.status(400).json({ error: 'Missing query' });
        return;
      }

      const contextParts = [
        context.professorName ? `Target Professor: ${context.professorName}` : '',
        context.branchName ? `Branch/Department: ${context.branchName}` : '',
        context.company ? `Target Company/Organization: ${context.company}` : '',
      ].filter(Boolean);

      const prompt = contextParts.length
        ? `Student context:\n${contextParts.join('\n')}\n\nRequest:\n${query}`
        : query;

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: prompt,
        config: {
          systemInstruction:
            'Provide well-structured, concise markdown with **bold** section headers and `- ` bullet points tailored for an IIT Ropar student preparing for internships and technical roles.',
          tools: [{ googleSearch: {} }],
        },
      });

      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const seenUrls = new Set<string>();
      const sources: Array<{ url: string; domain: string }> = [];
      for (const ch of chunks) {
        const uri = ch?.web?.uri;
        if (!uri || seenUrls.has(uri)) continue;
        seenUrls.add(uri);
        let domain = 'web';
        try {
          domain = new URL(uri).hostname.replace(/^www\./, '');
        } catch {
          domain = uri;
        }
        sources.push({ url: uri, domain });
      }

      res.json({
        content: response.text ?? '',
        sources,
      });
    } catch (err: any) {
      console.error('/api/ai/search error:', err);
      res.status(500).json({ error: err?.message || 'AI search failed' });
    }
  });

  app.post('/api/external/gemini/generateText', async (req: Request, res: Response) => {
    try {
      const text = String(req.body?.text || '').trim();
      if (!text) {
        res.status(400).json({ error: 'Missing text prompt' });
        return;
      }
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: text,
      });
      res.json({ text: response.text ?? '', candidates: [{ output: response.text ?? '' }] });
    } catch (err: any) {
      console.error('/api/external/gemini/generateText error:', err);
      res.status(500).json({ error: err?.message || 'Gemini generateText failed' });
    }
  });

  app.post('/api/external/perplexity/chat-completions', async (req: Request, res: Response) => {
    try {
      const messages = Array.isArray(req.body?.messages) ? req.body.messages : [];
      const combined = messages.map((m: any) => `${m.role || 'user'}: ${m.content || ''}`).join('\n');
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: combined || 'Provide a helpful career engineering summary.',
        config: {
          tools: [{ googleSearch: {} }],
        },
      });
      res.json({
        choices: [{ message: { role: 'assistant', content: response.text ?? '' } }],
      });
    } catch (err: any) {
      console.error('/api/external/perplexity/chat-completions error:', err);
      res.status(500).json({ error: err?.message || 'Search completion failed' });
    }
  });

  // --- Google Custom Search Proxy (uses real CSE keys if configured, else assumed domain items) ---
  app.post('/api/external/google-cse', async (req: Request, res: Response) => {
    const q = String(req.body?.q || '').trim();
    if (!q) {
      res.status(400).json({ error: 'Missing required field: q' });
      return;
    }
    const section = String(req.body?.section || 'PROJECTS').toUpperCase();
    const apiKey = process.env[`GOOGLE_CSE_KEY_${section}`] || process.env[`VITE_GOOGLE_CSE_KEY_${section}`] || '';
    const cx = process.env[`GOOGLE_CSE_CX_${section}`] || process.env[`VITE_GOOGLE_CSE_CX_${section}`] || '';

    if (apiKey && cx) {
      try {
        const num = Math.min(10, Math.max(1, Number(req.body?.num || 10)));
        const start = Math.min(91, Math.max(1, Number(req.body?.start || 1)));
        const dateRestrict = req.body?.dateRestrict ? String(req.body.dateRestrict).trim() : '';
        const searchUrl = new URL('https://www.googleapis.com/customsearch/v1');
        searchUrl.searchParams.set('key', apiKey);
        searchUrl.searchParams.set('cx', cx);
        searchUrl.searchParams.set('q', q);
        searchUrl.searchParams.set('num', String(num));
        searchUrl.searchParams.set('start', String(start));
        if (dateRestrict) searchUrl.searchParams.set('dateRestrict', dateRestrict);
        const upstream = await fetch(searchUrl.toString());
        const json = await upstream.json();
        res.status(upstream.status).json(json);
        return;
      } catch (err) {
        console.warn('Google CSE upstream failed, using assumed items:', err);
      }
    }

    const items = getAssumedGoogleCseItems(section, q);
    res.json({
      items,
      searchInformation: { totalResults: String(items.length) },
    });
  });

  // --- Assumed Static Datasets & Asset Fallbacks ---

  app.get('/converted_image.png', (_req: Request, res: Response, next) => {
    const filePath = path.resolve(process.cwd(), 'converted_image.png');
    if (fs.existsSync(filePath)) {
      res.sendFile(filePath);
      return;
    }
    next();
  });

  app.get('/ai department/hs 202 project - AI.csv', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.send(AI_DEPARTMENT_CSV);
  });

  app.get('/pyqs/index.json', (_req: Request, res: Response) => {
    res.json({
      CS: ['CS/GATE_CS_2025_Paper.pdf', 'CS/GATE_CS_2024_Paper.pdf'],
      DA: ['DA/GATE_DA_2025_Paper.pdf', 'DA/GATE_DA_2024_Paper.pdf'],
      EE: ['EE/GATE_EE_2025_Paper.pdf', 'EE/GATE_EE_2024_Paper.pdf'],
      EC: ['EC/GATE_EC_2025_Paper.pdf', 'EC/GATE_EC_2024_Paper.pdf'],
      ME: ['ME/GATE_ME_2025_Paper.pdf', 'ME/GATE_ME_2024_Paper.pdf'],
      CE: ['CE/GATE_CE_2025_Paper.pdf'],
      CH: ['CH/GATE_CH_2025_Paper.pdf'],
      MA: ['MA/GATE_MA_2025_Paper.pdf'],
      PH: ['PH/GATE_PH_2025_Paper.pdf'],
    });
  });

  app.get(/^\/(syllabus|pyqs)\/.*\.pdf$/i, (req: Request, res: Response) => {
    const filename = path.basename(req.path).replace(/\.pdf$/i, '');
    res.setHeader('Content-Type', 'application/pdf');
    res.send(buildMinimalPdf(filename));
  });

  app.get(/^\/(photos|electrical|cse|me|ch|ce|hs|mt|ma|ph|ai department|logo)\/.*\.(png|jpg|jpeg|webp|svg)$/i, (req: Request, res: Response) => {
    const publicPath = path.resolve(process.cwd(), 'public', req.path.replace(/^\/+/, ''));
    if (fs.existsSync(publicPath)) {
      res.sendFile(publicPath);
      return;
    }
    const base = path.basename(req.path);
    res.setHeader('Content-Type', 'image/svg+xml');
    res.send(buildAvatarSvg(base));
  });

  // --- Vite Dev Middleware or Production Dist ---
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, HOST, () => {
    console.log(`Career Booster server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
