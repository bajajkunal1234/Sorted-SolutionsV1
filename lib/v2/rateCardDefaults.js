/**
 * Default Rate Card configurations and price lists (+7% adjusted over benchmark market rates)
 * for each of the 6 primary appliance service categories.
 * Editable in Admin > Reports > Website Settings > Category Pages > Rate Card.
 */

export const RATE_CARD_DEFAULTS = {
    "refrigerator-repair": {
        "enabled": true,
        "title": "Refrigerator Rate Card",
        "labourNote": "Labour charges are extra where applicable and capped at ₹399 per appliance. All part prices include sourcing and conveyance.",
        "items": [
            {
                "id": "refrigerator-repair-rc-1",
                "name": "Power Cord",
                "group": "Single Door - Power Unit",
                "price": 375,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-2",
                "name": "Power 3 Pin Plug Top",
                "group": "Single Door - Power Unit",
                "price": 107,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-3",
                "name": "Repair - Inverter PCB (Single Door)",
                "group": "Single Door - Power Unit",
                "price": 2140,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-4",
                "name": "Replace (New) - Inverter PCB (Single Door)",
                "group": "Single Door - Power Unit",
                "price": 3425,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-5",
                "name": "Repair - PCB (Single Door)",
                "group": "Single Door - Power Unit",
                "price": 1285,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-6",
                "name": "Damaged door - Repair",
                "group": "Single Door - Cooling Issue",
                "price": 964,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-7",
                "name": "Door / gasket Adjust",
                "group": "Single Door - Cooling Issue",
                "price": 107,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-8",
                "name": "Thermostat",
                "group": "Single Door - Cooling Issue",
                "price": 856,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-9",
                "name": "Complete door gasket with magnet (for all model)",
                "group": "Single Door - Cooling Issue",
                "price": 1070,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-10",
                "name": "Defrost Sensor",
                "group": "Single Door - Cooling Issue",
                "price": 535,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-11",
                "name": "Capillary",
                "group": "Single Door - Gas Charge",
                "price": 428,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-12",
                "name": "Dryer (Freezer)",
                "group": "Single Door - Gas Charge",
                "price": 171,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-13",
                "name": "Pin valve",
                "group": "Single Door - Gas Charge",
                "price": 107,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-14",
                "name": "Condensor coil",
                "group": "Single Door - Gas Charge",
                "price": 1070,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-15",
                "name": "Cooling Coil with Capillary (Single Door)",
                "group": "Single Door - Gas Charge",
                "price": 1552,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-16",
                "name": "Refrigerant Gas Charge (Single Door) > 100L",
                "group": "Single Door - Gas Charge",
                "price": 1819,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-17",
                "name": "Inverter Compressor",
                "group": "Single Door - Compressor",
                "price": 6955,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-18",
                "name": "Capacitor",
                "group": "Single Door - Compressor",
                "price": 161,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-19",
                "name": "Relay",
                "group": "Single Door - Compressor",
                "price": 375,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-20",
                "name": "Over Load Protector (OLP)",
                "group": "Single Door - Compressor",
                "price": 321,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-21",
                "name": "Relay + OLP Combo",
                "group": "Single Door - Compressor",
                "price": 696,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-22",
                "name": "Compressor (Single Door) including Relay+OLP+capacitor",
                "group": "Single Door - Compressor",
                "price": 3531,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-23",
                "name": "Drain Pipe",
                "group": "Single Door - Accessories",
                "price": 107,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-24",
                "name": "Drain tray",
                "group": "Single Door - Accessories",
                "price": 321,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-25",
                "name": "Copper pipe insulation",
                "group": "Single Door - Accessories",
                "price": 161,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-26",
                "name": "Door Lock",
                "group": "Single Door - Accessories",
                "price": 161,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-27",
                "name": "Door Switch",
                "group": "Single Door - Accessories",
                "price": 107,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-28",
                "name": "Bulb",
                "group": "Single Door - Accessories",
                "price": 64,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-29",
                "name": "LED Light",
                "group": "Single Door - Accessories",
                "price": 268,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-30",
                "name": "Bulb Holder",
                "group": "Single Door - Accessories",
                "price": 107,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-31",
                "name": "Door Leg",
                "group": "Single Door - Accessories",
                "price": 54,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-32",
                "name": "Drain cleaning",
                "group": "Single Door - Accessories",
                "price": 54,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-33",
                "name": "Freezer door (single door) > 200 ltr",
                "group": "Single Door - Accessories",
                "price": 696,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-34",
                "name": "Freezer door (single door) upto 200 ltr",
                "group": "Single Door - Accessories",
                "price": 428,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-35",
                "name": "Freezer door frame",
                "group": "Single Door - Accessories",
                "price": 482,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-36",
                "name": "Defrost cycle adjustment",
                "group": "Single Door - Minor Repair",
                "price": 0,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-37",
                "name": "Door-gap fix",
                "group": "Single Door - Minor Repair",
                "price": 0,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-38",
                "name": "Electrical contact fixing",
                "group": "Single Door - Minor Repair",
                "price": 0,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-39",
                "name": "Pipe and fan blade adjustment",
                "group": "Single Door - Minor Repair",
                "price": 0,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-40",
                "name": "Electrical Plug Adjustment",
                "group": "Single Door - Minor Repair",
                "price": 0,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-41",
                "name": "Refrigerator levelling",
                "group": "Single Door - Minor Repair",
                "price": 0,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-42",
                "name": "Refrigerator location correction",
                "group": "Single Door - Minor Repair",
                "price": 0,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-43",
                "name": "Temperature setting",
                "group": "Single Door - Minor Repair",
                "price": 0,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-44",
                "name": "Wire Retaping",
                "group": "Single Door - Minor Repair",
                "price": 0,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-45",
                "name": "Tray/Shelf Adjustment",
                "group": "Single Door - Minor Repair",
                "price": 0,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-46",
                "name": "Drain Tray Adjustment",
                "group": "Single Door - Minor Repair",
                "price": 0,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-47",
                "name": "LVT",
                "group": "Double Door - Power Unit",
                "price": 803,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-48",
                "name": "Power 3 Pin Plug Top",
                "group": "Double Door - Power Unit",
                "price": 107,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-49",
                "name": "Power Cord",
                "group": "Double Door - Power Unit",
                "price": 375,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-50",
                "name": "Repair - Inverter PCB (Double Door)",
                "group": "Double Door - Power Unit",
                "price": 2461,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-51",
                "name": "Repair - PCB (Double Door)",
                "group": "Double Door - Power Unit",
                "price": 1712,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-52",
                "name": "Replace (New) - PCB (Double Door)",
                "group": "Double Door - Power Unit",
                "price": 1,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-53",
                "name": "Coil Heater",
                "group": "Double Door - Defrost Issue",
                "price": 1819,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-54",
                "name": "Defrost Sensor",
                "group": "Double Door - Defrost Issue",
                "price": 642,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-55",
                "name": "Defrost Timer",
                "group": "Double Door - Defrost Issue",
                "price": 1017,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-56",
                "name": "Duct and Drain Cleaning",
                "group": "Double Door - Defrost Issue",
                "price": 321,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-57",
                "name": "Glass Heater",
                "group": "Double Door - Defrost Issue",
                "price": 963,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-58",
                "name": "P Cord heater",
                "group": "Double Door - Defrost Issue",
                "price": 1284,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-59",
                "name": "Bimetal",
                "group": "Double Door - Defrost Issue",
                "price": 535,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-60",
                "name": "Thermal Fuse",
                "group": "Double Door - Defrost Issue",
                "price": 214,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-61",
                "name": "Thermal Fuse and Bimetal both",
                "group": "Double Door - Defrost Issue",
                "price": 749,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-62",
                "name": "Defrost Sensor with Thermal fuse",
                "group": "Double Door - Defrost Issue",
                "price": 856,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-63",
                "name": "Rod Heater",
                "group": "Double Door - Defrost Issue",
                "price": 1070,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-64",
                "name": "Capillary",
                "group": "Double Door - Gas Charge",
                "price": 428,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-65",
                "name": "Condensor coil",
                "group": "Double Door - Gas Charge",
                "price": 1391,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-66",
                "name": "Cooling Coil (Double Door)",
                "group": "Double Door - Gas Charge",
                "price": 2675,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-67",
                "name": "Drain Tray Condensor",
                "group": "Double Door - Gas Charge",
                "price": 803,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-68",
                "name": "Dryer (Freezer)",
                "group": "Double Door - Gas Charge",
                "price": 214,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-69",
                "name": "Pin valve",
                "group": "Double Door - Gas Charge",
                "price": 107,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-70",
                "name": "Refrigerant Gas Charge (Double Door)",
                "group": "Double Door - Gas Charge",
                "price": 2194,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-71",
                "name": "Step Valve",
                "group": "Double Door - Gas Charge",
                "price": 1284,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-72",
                "name": "Capacitor",
                "group": "Double Door - Compressor Unit",
                "price": 161,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-73",
                "name": "Compressor <500 lit. including Relay,OLP,Capacitor (Double Door)",
                "group": "Double Door - Compressor Unit",
                "price": 5778,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-74",
                "name": "Compressor >500 lit. including Relay,OLP,Capacitor (Double Door)",
                "group": "Double Door - Compressor Unit",
                "price": 6238,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-75",
                "name": "Inverter Compressor",
                "group": "Double Door - Compressor Unit",
                "price": 8025,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-76",
                "name": "Over Load Protector (OLP)",
                "group": "Double Door - Compressor Unit",
                "price": 321,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-77",
                "name": "Relay",
                "group": "Double Door - Compressor Unit",
                "price": 375,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-78",
                "name": "Relay + OLP + Capacitor",
                "group": "Double Door - Compressor Unit",
                "price": 856,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-79",
                "name": "DC Fan Motor - Condenser",
                "group": "Double Door - Cooling Issue",
                "price": 2033,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-80",
                "name": "AC Fan Motor",
                "group": "Double Door - Cooling Issue",
                "price": 1445,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-81",
                "name": "Damaged door - Repair",
                "group": "Double Door - Cooling Issue",
                "price": 964,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-82",
                "name": "Damper Thermostat",
                "group": "Double Door - Cooling Issue",
                "price": 1177,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-83",
                "name": "DC Fan Motor - Freezer",
                "group": "Double Door - Cooling Issue",
                "price": 1926,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-84",
                "name": "DC Fan Motor - Refrigerator",
                "group": "Double Door - Cooling Issue",
                "price": 2033,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-85",
                "name": "Defrost Sensor",
                "group": "Double Door - Cooling Issue",
                "price": 535,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-86",
                "name": "Hitachi door repair 440 ltr.",
                "group": "Double Door - Cooling Issue",
                "price": 1391,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-87",
                "name": "Fan blade",
                "group": "Double Door - Cooling Issue",
                "price": 128,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-88",
                "name": "Ref door gasket & magnet above 400Ltrs",
                "group": "Double Door - Cooling Issue",
                "price": 2354,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-89",
                "name": "Ref door gasket & magnet below 400Ltrs",
                "group": "Double Door - Cooling Issue",
                "price": 1819,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-90",
                "name": "Room Sensor",
                "group": "Double Door - Cooling Issue",
                "price": 589,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-91",
                "name": "Rotary Switch",
                "group": "Double Door - Cooling Issue",
                "price": 642,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-92",
                "name": "Thermocol duct repair",
                "group": "Double Door - Cooling Issue",
                "price": 535,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-93",
                "name": "Thermostat",
                "group": "Double Door - Cooling Issue",
                "price": 856,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-94",
                "name": "Bulb",
                "group": "Double Door - Accessories",
                "price": 64,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-95",
                "name": "Bulb Holder",
                "group": "Double Door - Accessories",
                "price": 161,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-96",
                "name": "Copper pipe insulation",
                "group": "Double Door - Accessories",
                "price": 182,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-97",
                "name": "Door Lock",
                "group": "Double Door - Accessories",
                "price": 465,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-98",
                "name": "Door Switch",
                "group": "Double Door - Accessories",
                "price": 310,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-99",
                "name": "Drain Pipe",
                "group": "Double Door - Accessories",
                "price": 107,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-100",
                "name": "Drain tray",
                "group": "Double Door - Accessories",
                "price": 321,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-101",
                "name": "LED Light",
                "group": "Double Door - Accessories",
                "price": 310,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-102",
                "name": "Magnetic door switch",
                "group": "Double Door - Accessories",
                "price": 214,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-103",
                "name": "Thermostat knob",
                "group": "Double Door - Accessories",
                "price": 54,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-104",
                "name": "Door Leg",
                "group": "Double Door - Accessories",
                "price": 54,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-105",
                "name": "LVT",
                "group": "Side-by-Side Door - Power Unit",
                "price": 803,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-106",
                "name": "Power 3 Pin Plug Top",
                "group": "Side-by-Side Door - Power Unit",
                "price": 128,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-107",
                "name": "Power Cord",
                "group": "Side-by-Side Door - Power Unit",
                "price": 375,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-108",
                "name": "Repair - Inverter PCB (SBS)",
                "group": "Side-by-Side Door - Power Unit",
                "price": 3210,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-109",
                "name": "Repair - PCB (SBS)",
                "group": "Side-by-Side Door - Power Unit",
                "price": 2141,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-110",
                "name": "Replace (New) - PCB (SBS)",
                "group": "Side-by-Side Door - Power Unit",
                "price": 1,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-111",
                "name": "AC Fan Motor",
                "group": "Side-by-Side Door - Cooling Issue",
                "price": 1284,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-112",
                "name": "Damper Thermostat",
                "group": "Side-by-Side Door - Cooling Issue",
                "price": 1124,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-113",
                "name": "Fan blade",
                "group": "Side-by-Side Door - Cooling Issue",
                "price": 128,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-114",
                "name": "Room Sensor",
                "group": "Side-by-Side Door - Cooling Issue",
                "price": 642,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-115",
                "name": "Rotary Switch",
                "group": "Side-by-Side Door - Cooling Issue",
                "price": 910,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-116",
                "name": "Thermocol duct repair",
                "group": "Side-by-Side Door - Cooling Issue",
                "price": 535,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-117",
                "name": "Thermostat",
                "group": "Side-by-Side Door - Cooling Issue",
                "price": 910,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-118",
                "name": "DC Fan Motor - Freezer",
                "group": "Side-by-Side Door - Cooling Issue",
                "price": 2033,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-119",
                "name": "DC Fan Motor - Refrigerator",
                "group": "Side-by-Side Door - Cooling Issue",
                "price": 2033,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-120",
                "name": "DC Fan Motor - Condenser",
                "group": "Side-by-Side Door - Cooling Issue",
                "price": 2033,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-121",
                "name": "Door/Gasket adjust",
                "group": "Side-by-Side Door - Cooling Issue",
                "price": 428,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-122",
                "name": "Damaged door - Repair",
                "group": "Side-by-Side Door - Cooling Issue",
                "price": 964,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-123",
                "name": "Capillary",
                "group": "Side-by-Side Door - Gas Charge",
                "price": 375,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-124",
                "name": "Condensor coil",
                "group": "Side-by-Side Door - Gas Charge",
                "price": 1498,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-125",
                "name": "Dryer (Freezer)",
                "group": "Side-by-Side Door - Gas Charge",
                "price": 214,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-126",
                "name": "Pin valve",
                "group": "Side-by-Side Door - Gas Charge",
                "price": 107,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-127",
                "name": "Cooling Coil (Side By Side)",
                "group": "Side-by-Side Door - Gas Charge",
                "price": 3103,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-128",
                "name": "Refrigerant Gas Charge (SBS)",
                "group": "Side-by-Side Door - Gas Charge",
                "price": 2782,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-129",
                "name": "Sub Condensor",
                "group": "Side-by-Side Door - Gas Charge",
                "price": 856,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-130",
                "name": "Drain Tray Condenser",
                "group": "Side-by-Side Door - Gas Charge",
                "price": 803,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-131",
                "name": "Step Valve",
                "group": "Side-by-Side Door - Gas Charge",
                "price": 1284,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-132",
                "name": "Capacitor",
                "group": "Side-by-Side Door - Compressor Unit",
                "price": 161,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-133",
                "name": "Inverter Compressor",
                "group": "Side-by-Side Door - Compressor Unit",
                "price": 8025,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-134",
                "name": "Over Load Protector (OLP)",
                "group": "Side-by-Side Door - Compressor Unit",
                "price": 375,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-135",
                "name": "Relay",
                "group": "Side-by-Side Door - Compressor Unit",
                "price": 428,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-136",
                "name": "Relay + OLP + Capacitor",
                "group": "Side-by-Side Door - Compressor Unit",
                "price": 963,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-137",
                "name": "Compressor (Side By Side) including Relay, Olp and Capacitor",
                "group": "Side-by-Side Door - Compressor Unit",
                "price": 6955,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-138",
                "name": "Thermal Fuse",
                "group": "Side-by-Side Door - Defrost Issue",
                "price": 214,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-139",
                "name": "Thermal Fuse and Bimetal both",
                "group": "Side-by-Side Door - Defrost Issue",
                "price": 749,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-140",
                "name": "Defrost Sensor",
                "group": "Side-by-Side Door - Defrost Issue",
                "price": 642,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-141",
                "name": "Glass Heater",
                "group": "Side-by-Side Door - Defrost Issue",
                "price": 963,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-142",
                "name": "P Cord heater",
                "group": "Side-by-Side Door - Defrost Issue",
                "price": 1070,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-143",
                "name": "Defrost Sensor with Thermal fuse",
                "group": "Side-by-Side Door - Defrost Issue",
                "price": 856,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-144",
                "name": "Heater Coil",
                "group": "Side-by-Side Door - Defrost Issue",
                "price": 1766,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-145",
                "name": "Rod Heater",
                "group": "Side-by-Side Door - Defrost Issue",
                "price": 1070,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-146",
                "name": "Drain and Duct cleaning",
                "group": "Side-by-Side Door - Defrost Issue",
                "price": 321,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-147",
                "name": "Defrost Timer",
                "group": "Side-by-Side Door - Defrost Issue",
                "price": 1070,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-148",
                "name": "Ice maker kit",
                "group": "Side-by-Side Door - ICE/Water Dispenser",
                "price": 2675,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-149",
                "name": "Cube Solenoid Valve",
                "group": "Side-by-Side Door - ICE/Water Dispenser",
                "price": 1284,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-150",
                "name": "Auger motor",
                "group": "Side-by-Side Door - ICE/Water Dispenser",
                "price": 1605,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-151",
                "name": "Ice / Water lever switch",
                "group": "Side-by-Side Door - ICE/Water Dispenser",
                "price": 268,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-152",
                "name": "Ice /Water solenoid valve",
                "group": "Side-by-Side Door - ICE/Water Dispenser",
                "price": 1284,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-153",
                "name": "Ice Storage box",
                "group": "Side-by-Side Door - ICE/Water Dispenser",
                "price": 0,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-154",
                "name": "Replace ice Blade or flap",
                "group": "Side-by-Side Door - ICE/Water Dispenser",
                "price": 1,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-155",
                "name": "Ice tray",
                "group": "Side-by-Side Door - ICE/Water Dispenser",
                "price": 589,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-156",
                "name": "Water / Ice dispenser lever",
                "group": "Side-by-Side Door - ICE/Water Dispenser",
                "price": 1284,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-157",
                "name": "Water Filter",
                "group": "Side-by-Side Door - ICE/Water Dispenser",
                "price": 2140,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-158",
                "name": "Water pipe/connector 3 meter",
                "group": "Side-by-Side Door - ICE/Water Dispenser",
                "price": 375,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-159",
                "name": "Water tank with Pipe",
                "group": "Side-by-Side Door - ICE/Water Dispenser",
                "price": 1498,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-160",
                "name": "Bulb",
                "group": "Side-by-Side Door - Accessories",
                "price": 54,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-161",
                "name": "Copper pipe insulation",
                "group": "Side-by-Side Door - Accessories",
                "price": 182,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-162",
                "name": "Door switch",
                "group": "Side-by-Side Door - Accessories",
                "price": 268,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-163",
                "name": "Drain Pipe",
                "group": "Side-by-Side Door - Accessories",
                "price": 107,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-164",
                "name": "Drain tray",
                "group": "Side-by-Side Door - Accessories",
                "price": 428,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-165",
                "name": "LED Light",
                "group": "Side-by-Side Door - Accessories",
                "price": 310,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-166",
                "name": "Magnetic door switch",
                "group": "Side-by-Side Door - Accessories",
                "price": 214,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-167",
                "name": "Bulb Holder",
                "group": "Side-by-Side Door - Accessories",
                "price": 107,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-168",
                "name": "Temperature Knob",
                "group": "Side-by-Side Door - Accessories",
                "price": 54,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-169",
                "name": "Door Leg",
                "group": "Side-by-Side Door - Accessories",
                "price": 54,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-170",
                "name": "Door Switch",
                "group": "Side-by-Side Door - Accessories",
                "price": 310,
                "labour": 0
            },
            {
                "id": "refrigerator-repair-rc-171",
                "name": "Defrost cycle adjustment",
                "group": "Side-by-Side Door - Minor Repair",
                "price": 0,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-172",
                "name": "Door-gap fix",
                "group": "Side-by-Side Door - Minor Repair",
                "price": 0,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-173",
                "name": "Electrical contact fixing",
                "group": "Side-by-Side Door - Minor Repair",
                "price": 0,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-174",
                "name": "Pipe and fan blade adjustment",
                "group": "Side-by-Side Door - Minor Repair",
                "price": 0,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-175",
                "name": "Refrigerator levelling",
                "group": "Side-by-Side Door - Minor Repair",
                "price": 0,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-176",
                "name": "Electrical Plug Adjustment",
                "group": "Side-by-Side Door - Minor Repair",
                "price": 0,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-177",
                "name": "Refrigerator location correction",
                "group": "Side-by-Side Door - Minor Repair",
                "price": 0,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-178",
                "name": "Temperature setting",
                "group": "Side-by-Side Door - Minor Repair",
                "price": 0,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-179",
                "name": "Wire Retaping",
                "group": "Side-by-Side Door - Minor Repair",
                "price": 0,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-180",
                "name": "Tray/Shelf Adjustment",
                "group": "Side-by-Side Door - Minor Repair",
                "price": 0,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-181",
                "name": "Drain Tray Adjustment",
                "group": "Side-by-Side Door - Minor Repair",
                "price": 0,
                "labour": 399
            },
            {
                "id": "refrigerator-repair-rc-182",
                "name": "Minor Repair - Others",
                "group": "Side-by-Side Door - Minor Repair",
                "price": 0,
                "labour": 399
            }
        ]
    },
    "ac-repair": {
        "enabled": true,
        "title": "Air Conditioner Rate Card",
        "labourNote": "Labour charges are extra where applicable and capped at ₹1,000 per appliance. All part prices include sourcing and conveyance.",
        "items": [
            {
                "id": "ac-repair-rc-1",
                "name": "Non-Inverter PCB repaired",
                "group": "Electrical Parts",
                "price": 1289,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-2",
                "name": "Inverter PCB repaired",
                "group": "Electrical Parts",
                "price": 4499,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-3",
                "name": "LVT (Transformer)",
                "group": "Electrical Parts",
                "price": 1022,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-4",
                "name": "Replace sensor",
                "group": "Electrical Parts",
                "price": 920,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-5",
                "name": "Contactor replaced",
                "group": "Electrical Parts",
                "price": 744,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-6",
                "name": "Contactor Daikin/ O-General",
                "group": "Electrical Parts",
                "price": 1760,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-7",
                "name": "Convert PCB with remote",
                "group": "Electrical Parts",
                "price": 1289,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-8",
                "name": "Fan Capacitor - 2.5 to 10 mfd",
                "group": "Electrical Parts",
                "price": 760,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-9",
                "name": "Comp Capacitor - 25 to 60 mfd",
                "group": "Electrical Parts",
                "price": 920,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-10",
                "name": "Combo Capacitor (Comp+Fan)",
                "group": "Electrical Parts",
                "price": 1027,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-11",
                "name": "Fuse Change in PCB",
                "group": "Electrical Parts",
                "price": 492,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-12",
                "name": "Gas Charging",
                "group": "Gas Charging",
                "price": 3210,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-13",
                "name": "Flair nut replaced",
                "group": "Gas Charging",
                "price": 161,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-14",
                "name": "Copper Coil Condensor 1 ton Split",
                "group": "Gas Charging",
                "price": 3964,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-15",
                "name": "Copper Coil Condensor 1.5 ton Split",
                "group": "Gas Charging",
                "price": 4820,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-16",
                "name": "Copper Coil Condensor 2 ton Split",
                "group": "Gas Charging",
                "price": 5355,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-17",
                "name": "Capillary and filter replaced",
                "group": "Gas Charging",
                "price": 391,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-18",
                "name": "Compressor 0.8-1 ton",
                "group": "Gas Charging",
                "price": 6639,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-19",
                "name": "Compressor 1.5 ton",
                "group": "Gas Charging",
                "price": 9095,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-20",
                "name": "Compressor 2 ton",
                "group": "Gas Charging",
                "price": 10384,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-21",
                "name": "Expansion valve replaced",
                "group": "Gas Charging",
                "price": 968,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-22",
                "name": "Replacement Compressor (1 Ton)",
                "group": "Gas Charging",
                "price": 3964,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-23",
                "name": "Replacement Compressor (1.5 Ton)",
                "group": "Gas Charging",
                "price": 4499,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-24",
                "name": "Replacement Compressor (2 Ton)",
                "group": "Gas Charging",
                "price": 5034,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-25",
                "name": "Service valve replaced - 1/4",
                "group": "Gas Charging",
                "price": 449,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-26",
                "name": "Service valve replaced - 1/2",
                "group": "Gas Charging",
                "price": 449,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-27",
                "name": "Service valve replaced - 5/8",
                "group": "Gas Charging",
                "price": 562,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-28",
                "name": "Copper Cooling Coil (Split AC) - 1 Ton",
                "group": "Gas Charging",
                "price": 5569,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-29",
                "name": "Copper Cooling Coil (Split AC) - 1.5 Ton",
                "group": "Gas Charging",
                "price": 6639,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-30",
                "name": "Copper Cooling Coil (Split AC) - 2 Ton",
                "group": "Gas Charging",
                "price": 8076,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-31",
                "name": "Copper Cooling Coil (Split AC) O General & Mitshubishi - 1.5 Ton",
                "group": "Gas Charging",
                "price": 7709,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-32",
                "name": "Copper Cooling Coil/Condensor Coil (Window AC) - 1 Ton",
                "group": "Gas Charging",
                "price": 4499,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-33",
                "name": "Copper Cooling Coil/Condensor Coil (Window AC) - 1.5 Ton",
                "group": "Gas Charging",
                "price": 5034,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-34",
                "name": "Copper Cooling Coil/Condensor Coil (Window AC) - 2 Ton",
                "group": "Gas Charging",
                "price": 4874,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-35",
                "name": "Cooling coil repair with Anti-rust coating",
                "group": "Gas Charging",
                "price": 1011,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-36",
                "name": "Left side U band replacement",
                "group": "Gas Charging",
                "price": 1685,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-37",
                "name": "Copper Cooling Coil (Window AC) - 1 Ton",
                "group": "Gas Charging",
                "price": 4815,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-38",
                "name": "Copper Cooling Coil (Window AC) - 1.5 Ton",
                "group": "Gas Charging",
                "price": 5350,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-39",
                "name": "Copper Cooling Coil (Window AC) - 2 Ton",
                "group": "Gas Charging",
                "price": 5885,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-40",
                "name": "Copper Condenser Coil (Window AC) - 1.5 Ton",
                "group": "Gas Charging",
                "price": 5350,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-41",
                "name": "Copper Condenser Coil (Window AC) - 2 Ton",
                "group": "Gas Charging",
                "price": 5885,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-42",
                "name": "Copper Cooling / Condenser Coil (Window AC) - 1 Ton",
                "group": "Gas Charging",
                "price": 4815,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-43",
                "name": "Copper Cooling / Condenser Coil (Window AC) - 1.5 Ton",
                "group": "Gas Charging",
                "price": 5350,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-44",
                "name": "Fan motor - Split AC",
                "group": "Fan Motors",
                "price": 2135,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-45",
                "name": "Blower motor - Split AC",
                "group": "Fan Motors",
                "price": 2563,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-46",
                "name": "Blower replaced",
                "group": "Fan Motors",
                "price": 1386,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-47",
                "name": "Replace Flap/Swing Motor",
                "group": "Fan Motors",
                "price": 974,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-48",
                "name": "Motor Bearing Change",
                "group": "Fan Motors",
                "price": 754,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-49",
                "name": "Fan motor - Window AC",
                "group": "Fan Motors",
                "price": 2991,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-50",
                "name": "Blower motor (DC) - Split AC",
                "group": "Fan Motors",
                "price": 4264,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-51",
                "name": "Fan motor (DC) - Split AC",
                "group": "Fan Motors",
                "price": 4264,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-52",
                "name": "1 ft copper pipe set (insulation, wire per ft)",
                "group": "Service & Installation",
                "price": 391,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-53",
                "name": "Split AC Wall stand",
                "group": "Service & Installation",
                "price": 824,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-54",
                "name": "Outdoor unit reinstalled",
                "group": "Service & Installation",
                "price": 867,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-55",
                "name": "Indoor unit reinstalled",
                "group": "Service & Installation",
                "price": 760,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-56",
                "name": "Fastner complete set",
                "group": "Service & Installation",
                "price": 214,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-57",
                "name": "Floor stand",
                "group": "Service & Installation",
                "price": 610,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-58",
                "name": "Universal back plate",
                "group": "Service & Installation",
                "price": 321,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-59",
                "name": "Foam-jet AC service",
                "group": "Service & Installation",
                "price": 669,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-60",
                "name": "AC installation",
                "group": "Service & Installation",
                "price": 1905,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-61",
                "name": "AC uninstallation",
                "group": "Service & Installation",
                "price": 786,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-62",
                "name": "Anti-rust spray (avoid gas leak)",
                "group": "Service & Installation",
                "price": 266,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-63",
                "name": "Lite AC service",
                "group": "Service & Installation",
                "price": 562,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-64",
                "name": "Drain Pipe replacement (1m)",
                "group": "Service & Installation",
                "price": 107,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-65",
                "name": "3/4 Core Wire (per meter)",
                "group": "Service & Installation",
                "price": 128,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-66",
                "name": "Outdoor/Indoor Connector",
                "group": "Service & Installation",
                "price": 161,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-67",
                "name": "AC installation/ uninstallation",
                "group": "Service & Installation",
                "price": 0,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-68",
                "name": "Water Leakage Repaired- Split AC",
                "group": "Minor Repairs",
                "price": 674,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-69",
                "name": "Adjust Grill Locks",
                "group": "Minor Repairs",
                "price": 57,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-70",
                "name": "Adjust pipe and tight compressor screw",
                "group": "Minor Repairs",
                "price": 57,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-71",
                "name": "Connector wires replaced (1m)",
                "group": "Minor Repairs",
                "price": 166,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-72",
                "name": "Tighten/ Replace Thimble",
                "group": "Minor Repairs",
                "price": 449,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-73",
                "name": "External Dust/stick removal",
                "group": "Minor Repairs",
                "price": 439,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-74",
                "name": "Noise adjustment in motor",
                "group": "Minor Repairs",
                "price": 102,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-75",
                "name": "Noise adjustment in blower",
                "group": "Minor Repairs",
                "price": 102,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-76",
                "name": "Noise adjustment in cabinet",
                "group": "Minor Repairs",
                "price": 102,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-77",
                "name": "Noise adjustment in swing flap",
                "group": "Minor Repairs",
                "price": 102,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-78",
                "name": "Water Leakage Repaired- Window AC",
                "group": "Minor Repairs",
                "price": 492,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-79",
                "name": "Drain pipe adjust",
                "group": "Minor Repairs",
                "price": 107,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-80",
                "name": "Insulation refix",
                "group": "Minor Repairs",
                "price": 439,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-81",
                "name": "AC fan blade",
                "group": "Other Parts",
                "price": 958,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-82",
                "name": "Grill Cover",
                "group": "Other Parts",
                "price": 1664,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-83",
                "name": "Swing blade replaced",
                "group": "Other Parts",
                "price": 824,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-84",
                "name": "Universal remote",
                "group": "Other Parts",
                "price": 540,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-85",
                "name": "Water tray",
                "group": "Other Parts",
                "price": 760,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-86",
                "name": "Stabilizer repair",
                "group": "Other Parts",
                "price": 1289,
                "labour": 315
            },
            {
                "id": "ac-repair-rc-87",
                "name": "Sleeves (per piece)",
                "group": "Other Parts",
                "price": 54,
                "labour": 0
            },
            {
                "id": "ac-repair-rc-88",
                "name": "Stabilizer connection",
                "group": "Other Parts",
                "price": 439,
                "labour": 0
            }
        ]
    },
    "washing-machine-repair": {
        "enabled": true,
        "title": "Washing Machine Rate Card",
        "labourNote": "Labour charges are extra where applicable and capped at ₹299 per appliance. All part prices include sourcing and conveyance.",
        "items": [
            {
                "id": "washing-machine-repair-rc-1",
                "name": "Power 3 Pin Plug Top",
                "group": "Semi Automatic WM - Power Unit",
                "price": 214,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-2",
                "name": "Power Cord",
                "group": "Semi Automatic WM - Power Unit",
                "price": 375,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-3",
                "name": "Re wiring (Heavy damage)",
                "group": "Semi Automatic WM - Power Unit",
                "price": 696,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-4",
                "name": "Timer Wash (Electro Mechanical)",
                "group": "Semi Automatic WM - Wash Issue",
                "price": 1070,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-5",
                "name": "Pulsator Snap",
                "group": "Semi Automatic WM - Wash Issue",
                "price": 214,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-6",
                "name": "Thermostat",
                "group": "Semi Automatic WM - Wash Issue",
                "price": 428,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-7",
                "name": "Pulsator with snap",
                "group": "Semi Automatic WM - Wash Issue",
                "price": 963,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-8",
                "name": "Gear Box (With Pulley)",
                "group": "Semi Automatic WM - Wash Issue",
                "price": 1632,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-9",
                "name": "Heater",
                "group": "Semi Automatic WM - Wash Issue",
                "price": 856,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-10",
                "name": "Motor Pulley",
                "group": "Semi Automatic WM - Wash Issue",
                "price": 589,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-11",
                "name": "Spin & Wash Capacitor",
                "group": "Semi Automatic WM - Wash Issue",
                "price": 524,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-12",
                "name": "Wash Motor",
                "group": "Semi Automatic WM - Wash Issue",
                "price": 1892,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-13",
                "name": "Wash Timer",
                "group": "Semi Automatic WM - Wash Issue",
                "price": 803,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-14",
                "name": "V Belt",
                "group": "Semi Automatic WM - Wash Issue",
                "price": 375,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-15",
                "name": "Spin Lid",
                "group": "Semi Automatic WM - Spin Issue",
                "price": 749,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-16",
                "name": "Spin Lid Switch",
                "group": "Semi Automatic WM - Spin Issue",
                "price": 268,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-17",
                "name": "Spin Tub",
                "group": "Semi Automatic WM - Spin Issue",
                "price": 1284,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-18",
                "name": "Spin tub bellow",
                "group": "Semi Automatic WM - Spin Issue",
                "price": 482,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-19",
                "name": "Timer Spin",
                "group": "Semi Automatic WM - Spin Issue",
                "price": 675,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-20",
                "name": "Assembly Shocker 3 Qty",
                "group": "Semi Automatic WM - Spin Issue",
                "price": 482,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-21",
                "name": "Spin Motor",
                "group": "Semi Automatic WM - Spin Issue",
                "price": 1926,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-22",
                "name": "Coupler / Brake Wheel",
                "group": "Semi Automatic WM - Spin Issue",
                "price": 428,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-23",
                "name": "Coupler Bush",
                "group": "Semi Automatic WM - Spin Issue",
                "price": 161,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-24",
                "name": "Brake Shoe",
                "group": "Semi Automatic WM - Spin Issue",
                "price": 214,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-25",
                "name": "Brake Plate",
                "group": "Semi Automatic WM - Spin Issue",
                "price": 375,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-26",
                "name": "Lid Spring",
                "group": "Semi Automatic WM - Spin Issue",
                "price": 161,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-27",
                "name": "Brake Wire",
                "group": "Semi Automatic WM - Spin Issue",
                "price": 214,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-28",
                "name": "Drain Bellow",
                "group": "Semi Automatic WM - Water Leakage",
                "price": 268,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-29",
                "name": "Drain Valve Assembly",
                "group": "Semi Automatic WM - Water Leakage",
                "price": 482,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-30",
                "name": "Drain Valve Spring",
                "group": "Semi Automatic WM - Water Leakage",
                "price": 54,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-31",
                "name": "Drain Case Cleaning",
                "group": "Semi Automatic WM - Water Leakage",
                "price": 214,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-32",
                "name": "Panel Top Cover",
                "group": "Semi Automatic WM - Accessories",
                "price": 1070,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-33",
                "name": "Descaling Powder",
                "group": "Semi Automatic WM - Accessories",
                "price": 161,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-34",
                "name": "Rat Mesh",
                "group": "Semi Automatic WM - Accessories",
                "price": 428,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-35",
                "name": "Wash Lid",
                "group": "Semi Automatic WM - Accessories",
                "price": 856,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-36",
                "name": "Back Cover",
                "group": "Semi Automatic WM - Accessories",
                "price": 535,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-37",
                "name": "Drain Strip",
                "group": "Semi Automatic WM - Accessories",
                "price": 107,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-38",
                "name": "Over Flow Pipe",
                "group": "Semi Automatic WM - Accessories",
                "price": 235,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-39",
                "name": "Spin Cap",
                "group": "Semi Automatic WM - Accessories",
                "price": 214,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-40",
                "name": "Outer Body / Cabinet",
                "group": "Semi Automatic WM - Accessories",
                "price": 2675,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-41",
                "name": "Drain Selector",
                "group": "Semi Automatic WM - Accessories",
                "price": 107,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-42",
                "name": "Drain Pipe",
                "group": "Semi Automatic WM - Accessories",
                "price": 214,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-43",
                "name": "Lint / Magic filter",
                "group": "Semi Automatic WM - Accessories",
                "price": 268,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-44",
                "name": "Knob",
                "group": "Semi Automatic WM - Accessories",
                "price": 170,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-45",
                "name": "Inlet Pipe",
                "group": "Semi Automatic WM - Accessories",
                "price": 214,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-46",
                "name": "Washing Machine Cover",
                "group": "Semi Automatic WM - Accessories",
                "price": 535,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-47",
                "name": "Repair - Inverter PCB (Top Load)",
                "group": "Top Load WM - Power Unit",
                "price": 2408,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-48",
                "name": "Power 3 Pin Plug Top",
                "group": "Top Load WM - Power Unit",
                "price": 214,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-49",
                "name": "Power Cord",
                "group": "Top Load WM - Power Unit",
                "price": 375,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-50",
                "name": "Wiring Kit",
                "group": "Top Load WM - Power Unit",
                "price": 0,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-51",
                "name": "Replace (New) - Display PCB (Top Load)",
                "group": "Top Load WM - Power Unit",
                "price": 1,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-52",
                "name": "Replace (New) - PCB (Top Load)",
                "group": "Top Load WM - Power Unit",
                "price": 1,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-53",
                "name": "LVT",
                "group": "Top Load WM - Power Unit",
                "price": 696,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-54",
                "name": "Repair - PCB (Top Load)",
                "group": "Top Load WM - Power Unit",
                "price": 1819,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-55",
                "name": "Tap Adaptor",
                "group": "Top Load WM - Power Unit",
                "price": 396,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-56",
                "name": "Filter cleaning",
                "group": "Top Load WM - Power Unit",
                "price": 0,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-57",
                "name": "Capacitor",
                "group": "Top Load WM - Wash Issue",
                "price": 482,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-58",
                "name": "Motor Pulley",
                "group": "Top Load WM - Wash Issue",
                "price": 482,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-59",
                "name": "Pulsator Snap",
                "group": "Top Load WM - Wash Issue",
                "price": 214,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-60",
                "name": "Pressure sensor with pipe",
                "group": "Top Load WM - Wash Issue",
                "price": 963,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-61",
                "name": "Agitator",
                "group": "Top Load WM - Wash Issue",
                "price": 910,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-62",
                "name": "Outer tub",
                "group": "Top Load WM - Wash Issue",
                "price": 2140,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-63",
                "name": "Pulsator with snap",
                "group": "Top Load WM - Wash Issue",
                "price": 1188,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-64",
                "name": "Sensor Pipe",
                "group": "Top Load WM - Wash Issue",
                "price": 194,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-65",
                "name": "Drain Cleaning",
                "group": "Top Load WM - Wash Issue",
                "price": 107,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-66",
                "name": "Door Lock (Top Load)",
                "group": "Top Load WM - Wash Issue",
                "price": 1552,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-67",
                "name": "Brake Arm - (Whirlpool)",
                "group": "Top Load WM - Wash Issue",
                "price": 1284,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-68",
                "name": "AC Inlet Valve 1 way",
                "group": "Top Load WM - Wash Issue",
                "price": 803,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-69",
                "name": "AC Inlet Valve 2 way",
                "group": "Top Load WM - Wash Issue",
                "price": 1070,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-70",
                "name": "AC Inlet valve 3/4 way",
                "group": "Top Load WM - Wash Issue",
                "price": 1498,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-71",
                "name": "DC Inlet Valve 1 way",
                "group": "Top Load WM - Wash Issue",
                "price": 1069,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-72",
                "name": "DC Inlet Valve 2 way",
                "group": "Top Load WM - Wash Issue",
                "price": 1552,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-73",
                "name": "DC Inlet valve 3/4 way",
                "group": "Top Load WM - Wash Issue",
                "price": 2140,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-74",
                "name": "Main Motor",
                "group": "Top Load WM - Wash Issue",
                "price": 2121,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-75",
                "name": "Hall sensor",
                "group": "Top Load WM - Wash Issue",
                "price": 963,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-76",
                "name": "Direct Drive Motor",
                "group": "Top Load WM - Wash Issue",
                "price": 4280,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-77",
                "name": "Heater Sensor",
                "group": "Top Load WM - Wash Issue",
                "price": 375,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-78",
                "name": "Heater",
                "group": "Top Load WM - Wash Issue",
                "price": 803,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-79",
                "name": "Chuck Nut",
                "group": "Top Load WM - Wash Issue",
                "price": 268,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-80",
                "name": "V Belt",
                "group": "Top Load WM - Wash Issue",
                "price": 375,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-81",
                "name": "Pressure sensor wiring",
                "group": "Top Load WM - Wash Issue",
                "price": 375,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-82",
                "name": "Whirlpool Capacitor",
                "group": "Top Load WM - Wash Issue",
                "price": 696,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-83",
                "name": "Damper rod / Balancing Rods (4 Qty)",
                "group": "Top Load WM - Spin Issue",
                "price": 1605,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-84",
                "name": "Haier 6.5kg Clutch Assembly",
                "group": "Top Load WM - Spin Issue",
                "price": 4066,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-85",
                "name": "Lid/Magnet Switch",
                "group": "Top Load WM - Spin Issue",
                "price": 407,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-86",
                "name": "Spin lid",
                "group": "Top Load WM - Spin Issue",
                "price": 589,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-87",
                "name": "Inner drum Plastic / Steel",
                "group": "Top Load WM - Spin Issue",
                "price": 2354,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-88",
                "name": "DC Drain Motor",
                "group": "Top Load WM - Spin Issue",
                "price": 1819,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-89",
                "name": "Clutch assembly",
                "group": "Top Load WM - Spin Issue",
                "price": 3906,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-90",
                "name": "Whirlpool - TSP (Complete Mechanism with hub)",
                "group": "Top Load WM - Spin Issue",
                "price": 4815,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-91",
                "name": "AC Drain Motor",
                "group": "Top Load WM - Spin Issue",
                "price": 1445,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-92",
                "name": "Hub (Flange)",
                "group": "Top Load WM - Spin Issue",
                "price": 1070,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-93",
                "name": "Inner Drain Hose",
                "group": "Top Load WM - Water Leakage",
                "price": 321,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-94",
                "name": "Drain Case Assembly (D V Case Assembly)",
                "group": "Top Load WM - Water Leakage",
                "price": 1070,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-95",
                "name": "Drain Bellow",
                "group": "Top Load WM - Water Leakage",
                "price": 310,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-96",
                "name": "Drain Valve Spring",
                "group": "Top Load WM - Water Leakage",
                "price": 107,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-97",
                "name": "Drain Case Cleaning",
                "group": "Top Load WM - Water Leakage",
                "price": 321,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-98",
                "name": "Rat Mesh",
                "group": "Top Load WM - Accessories",
                "price": 428,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-99",
                "name": "Chemical Wash - Drum Dismantling & Assembling",
                "group": "Top Load WM - Accessories",
                "price": 1391,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-100",
                "name": "Inner Drain Hose",
                "group": "Top Load WM - Accessories",
                "price": 321,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-101",
                "name": "Outer Body / Cabinet",
                "group": "Top Load WM - Accessories",
                "price": 3210,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-102",
                "name": "Inner drum Plastic / Steel",
                "group": "Top Load WM - Accessories",
                "price": 2354,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-103",
                "name": "Stand/Trolley",
                "group": "Top Load WM - Accessories",
                "price": 963,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-104",
                "name": "Descaling Powder",
                "group": "Top Load WM - Accessories",
                "price": 161,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-105",
                "name": "Extension Inlet Pipe 4Mtr (with adaptor)",
                "group": "Top Load WM - Accessories",
                "price": 642,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-106",
                "name": "Tub/Drain/Detergent-drawer Hose Rubber pipe",
                "group": "Top Load WM - Accessories",
                "price": 589,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-107",
                "name": "Sensor Pipe",
                "group": "Top Load WM - Accessories",
                "price": 161,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-108",
                "name": "Back Cover (Top Load)",
                "group": "Top Load WM - Accessories",
                "price": 696,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-109",
                "name": "Inlet Pipe / 1.5 Mtr with adaptor",
                "group": "Top Load WM - Accessories",
                "price": 482,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-110",
                "name": "Drain Pipe",
                "group": "Top Load WM - Accessories",
                "price": 321,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-111",
                "name": "Lint / Magic filter",
                "group": "Top Load WM - Accessories",
                "price": 321,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-112",
                "name": "Spin lid",
                "group": "Top Load WM - Accessories",
                "price": 589,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-113",
                "name": "Inlay Panel / Control Panel",
                "group": "Top Load WM - Accessories",
                "price": 535,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-114",
                "name": "Sensor Pipe (181)",
                "group": "Top Load WM - Accessories",
                "price": 194,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-115",
                "name": "Pulsator with snap",
                "group": "Top Load WM - Accessories",
                "price": 1188,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-116",
                "name": "Pulsator Snap",
                "group": "Top Load WM - Accessories",
                "price": 214,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-117",
                "name": "Agitator",
                "group": "Top Load WM - Accessories",
                "price": 910,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-118",
                "name": "Power 3 Pin Plug Top",
                "group": "Top Load WM - Accessories",
                "price": 214,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-119",
                "name": "Outer tub",
                "group": "Top Load WM - Accessories",
                "price": 2140,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-120",
                "name": "Tap Adaptor",
                "group": "Top Load WM - Accessories",
                "price": 396,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-121",
                "name": "Motor Pulley",
                "group": "Top Load WM - Accessories",
                "price": 482,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-122",
                "name": "Knob",
                "group": "Top Load WM - Accessories",
                "price": 107,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-123",
                "name": "Washing Machine Cover",
                "group": "Top Load WM - Accessories",
                "price": 535,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-124",
                "name": "Water Filter",
                "group": "Top Load WM - Accessories",
                "price": 1284,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-125",
                "name": "Power 3 Pin Plug Top",
                "group": "Front Load WM - Power Unit",
                "price": 161,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-126",
                "name": "Power Cord",
                "group": "Front Load WM - Power Unit",
                "price": 375,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-127",
                "name": "Replace (New) - Display PCB (Front Load)",
                "group": "Front Load WM - Power Unit",
                "price": 1,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-128",
                "name": "Replace (New) - PCB (Front Load)",
                "group": "Front Load WM - Power Unit",
                "price": 1,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-129",
                "name": "LVT",
                "group": "Front Load WM - Power Unit",
                "price": 696,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-130",
                "name": "Repair - PCB (Front Load)",
                "group": "Front Load WM - Power Unit",
                "price": 2568,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-131",
                "name": "Timer",
                "group": "Front Load WM - Power Unit",
                "price": 2354,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-132",
                "name": "Motor Control Unit (MCU)",
                "group": "Front Load WM - Power Unit",
                "price": 1552,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-133",
                "name": "Repair - Inverter PCB (Front Load)",
                "group": "Front Load WM - Power Unit",
                "price": 3103,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-134",
                "name": "DC Inlet valve 3/4 way",
                "group": "Front Load WM - Wash Issue",
                "price": 2140,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-135",
                "name": "Door Lock (Front Load)",
                "group": "Front Load WM - Wash Issue",
                "price": 1552,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-136",
                "name": "Complete drum assembly (Bosch /Siemens)",
                "group": "Front Load WM - Wash Issue",
                "price": 9630,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-137",
                "name": "AC Inlet valve 3/4 way",
                "group": "Front Load WM - Wash Issue",
                "price": 1177,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-138",
                "name": "Gasket/ Door Diaphragm",
                "group": "Front Load WM - Wash Issue",
                "price": 1712,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-139",
                "name": "Complete Tub & Drum Assembly",
                "group": "Front Load WM - Wash Issue",
                "price": 6420,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-140",
                "name": "Front tub",
                "group": "Front Load WM - Wash Issue",
                "price": 1926,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-141",
                "name": "Back Tub (With bearings and seal)",
                "group": "Front Load WM - Wash Issue",
                "price": 3531,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-142",
                "name": "Capacitor",
                "group": "Front Load WM - Wash Issue",
                "price": 428,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-143",
                "name": "Pulley drive",
                "group": "Front Load WM - Wash Issue",
                "price": 803,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-144",
                "name": "Sensor Pipe",
                "group": "Front Load WM - Wash Issue",
                "price": 161,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-145",
                "name": "AC Inlet Valve 1 way",
                "group": "Front Load WM - Wash Issue",
                "price": 803,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-146",
                "name": "AC Inlet Valve 2 way",
                "group": "Front Load WM - Wash Issue",
                "price": 1070,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-147",
                "name": "Pressure sensor with pipe",
                "group": "Front Load WM - Wash Issue",
                "price": 963,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-148",
                "name": "DC Inlet Valve 1 way",
                "group": "Front Load WM - Wash Issue",
                "price": 1069,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-149",
                "name": "DC Inlet Valve 2 way",
                "group": "Front Load WM - Wash Issue",
                "price": 1552,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-150",
                "name": "Hall sensor",
                "group": "Front Load WM - Wash Issue",
                "price": 1124,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-151",
                "name": "Direct Drive Motor",
                "group": "Front Load WM - Wash Issue",
                "price": 4280,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-152",
                "name": "Heater",
                "group": "Front Load WM - Wash Issue",
                "price": 1070,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-153",
                "name": "Heater Sensor",
                "group": "Front Load WM - Wash Issue",
                "price": 535,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-154",
                "name": "Motor Universal",
                "group": "Front Load WM - Wash Issue",
                "price": 4280,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-155",
                "name": "V Belt",
                "group": "Front Load WM - Wash Issue",
                "price": 910,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-156",
                "name": "Drum Pulley",
                "group": "Front Load WM - Wash Issue",
                "price": 482,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-157",
                "name": "Shocker Set - 3 Pieces",
                "group": "Front Load WM - Noise Issue",
                "price": 2568,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-158",
                "name": "Flange shaft Tri angle",
                "group": "Front Load WM - Noise Issue",
                "price": 2782,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-159",
                "name": "Drum Bearing/ oil Seal with Cleaning",
                "group": "Front Load WM - Noise Issue",
                "price": 2675,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-160",
                "name": "Shocker Set - 2 pieces",
                "group": "Front Load WM - Noise Issue",
                "price": 1712,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-161",
                "name": "Drain Pump Motor",
                "group": "Front Load WM - Spin Issue",
                "price": 1552,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-162",
                "name": "Assembly Drain Pump",
                "group": "Front Load WM - Spin Issue",
                "price": 1498,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-163",
                "name": "Drain Pump Motor (Double way)",
                "group": "Front Load WM - Spin Issue",
                "price": 2354,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-164",
                "name": "DC Drain Pump Motor",
                "group": "Front Load WM - Spin Issue",
                "price": 2354,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-165",
                "name": "Drain Cleaning",
                "group": "Front Load WM - Water Leakage",
                "price": 107,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-166",
                "name": "Drain Rubber Hose",
                "group": "Front Load WM - Water Leakage",
                "price": 749,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-167",
                "name": "Chemical Wash - Drum Dismantling & Assembling",
                "group": "Front Load WM - Accessories",
                "price": 1605,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-168",
                "name": "Frontload Trolly (Stand)",
                "group": "Front Load WM - Accessories",
                "price": 1391,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-169",
                "name": "Rat Mesh",
                "group": "Front Load WM - Accessories",
                "price": 428,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-170",
                "name": "Door Hinge",
                "group": "Front Load WM - Accessories",
                "price": 1177,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-171",
                "name": "Descaling Powder",
                "group": "Front Load WM - Accessories",
                "price": 161,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-172",
                "name": "Outer body / Cabinet",
                "group": "Front Load WM - Accessories",
                "price": 3745,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-173",
                "name": "Dispenser Angle",
                "group": "Front Load WM - Accessories",
                "price": 482,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-174",
                "name": "Water Filter (Front Load)",
                "group": "Front Load WM - Accessories",
                "price": 1,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-175",
                "name": "Extension Inlet Pipe 4Mtr (with adaptor)",
                "group": "Front Load WM - Accessories",
                "price": 642,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-176",
                "name": "Drain Rubber Hose",
                "group": "Front Load WM - Accessories",
                "price": 749,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-177",
                "name": "Drain Pipe",
                "group": "Front Load WM - Accessories",
                "price": 321,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-178",
                "name": "Inlet Pipe / 1.5 Mtr with adaptor",
                "group": "Front Load WM - Accessories",
                "price": 482,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-179",
                "name": "Knob",
                "group": "Front Load WM - Accessories",
                "price": 107,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-180",
                "name": "Noise Filter",
                "group": "Front Load WM - Accessories",
                "price": 535,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-181",
                "name": "Inlay Panel / Control Panel",
                "group": "Front Load WM - Accessories",
                "price": 749,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-182",
                "name": "Sensor Pipe",
                "group": "Front Load WM - Accessories",
                "price": 161,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-183",
                "name": "Tap Adaptor",
                "group": "Front Load WM - Accessories",
                "price": 396,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-184",
                "name": "Power 3 Pin Plug Top",
                "group": "Front Load WM - Accessories",
                "price": 161,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-185",
                "name": "Back Tub (With bearings and seal)",
                "group": "Front Load WM - Accessories",
                "price": 3531,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-186",
                "name": "Tub/Drain/Detergent-drawer Hose Rubber pipe",
                "group": "Front Load WM - Accessories",
                "price": 589,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-187",
                "name": "Power Cord",
                "group": "Front Load WM - Accessories",
                "price": 375,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-188",
                "name": "Gasket/ Door Diaphragm",
                "group": "Front Load WM - Accessories",
                "price": 1712,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-189",
                "name": "Gasket Spring",
                "group": "Front Load WM - Accessories",
                "price": 161,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-190",
                "name": "Front holder/ Door lever",
                "group": "Front Load WM - Accessories",
                "price": 856,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-191",
                "name": "Back holder",
                "group": "Front Load WM - Accessories",
                "price": 642,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-192",
                "name": "Washing Machine Cover",
                "group": "Front Load WM - Accessories",
                "price": 856,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-193",
                "name": "Pulley drive",
                "group": "Front Load WM - Accessories",
                "price": 803,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-194",
                "name": "Outer Tub",
                "group": "Front Load WM - Accessories",
                "price": 2675,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-195",
                "name": "Door assembly",
                "group": "Front Load WM - Accessories",
                "price": 1926,
                "labour": 0
            },
            {
                "id": "washing-machine-repair-rc-196",
                "name": "Electrical Plug Adjustment",
                "group": "Minor Repair - Semi Automatic",
                "price": 0,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-197",
                "name": "Drain Pipe Adjustment",
                "group": "Minor Repair - Semi Automatic",
                "price": 0,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-198",
                "name": "Wire Retaping",
                "group": "Minor Repair - Semi Automatic",
                "price": 0,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-199",
                "name": "Machine Level Adjustment",
                "group": "Minor Repair - Semi Automatic",
                "price": 0,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-200",
                "name": "Cloth/Coin stuck",
                "group": "Minor Repair - Semi Automatic",
                "price": 0,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-201",
                "name": "Belt Adjustment",
                "group": "Minor Repair - Semi Automatic",
                "price": 0,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-202",
                "name": "Body Cabinet Adjustment",
                "group": "Minor Repair - Semi Automatic",
                "price": 0,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-203",
                "name": "Washing Machine Installation",
                "group": "Installation",
                "price": 107,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-204",
                "name": "Descaling",
                "group": "Descaling",
                "price": 214,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-205",
                "name": "Top load deep cleaning",
                "group": "Descaling",
                "price": 856,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-206",
                "name": "Front load deep cleaning",
                "group": "Descaling",
                "price": 1391,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-207",
                "name": "Detergent Drawer Adjustment",
                "group": "Minor Repair - Automatic",
                "price": 0,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-208",
                "name": "Tap Adapter fixing",
                "group": "Minor Repair - Automatic",
                "price": 0,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-209",
                "name": "Drain Pipe Adjustment",
                "group": "Minor Repair - Automatic",
                "price": 0,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-210",
                "name": "Filter cleaning",
                "group": "Minor Repair - Automatic",
                "price": 0,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-211",
                "name": "Electrical Plug Adjustment",
                "group": "Minor Repair - Automatic",
                "price": 0,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-212",
                "name": "Belt Adjustment",
                "group": "Minor Repair - Automatic",
                "price": 0,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-213",
                "name": "Cloth/Coin stuck",
                "group": "Minor Repair - Automatic",
                "price": 0,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-214",
                "name": "Machine Level Adjustment",
                "group": "Minor Repair - Automatic",
                "price": 0,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-215",
                "name": "Body Cabinet Adjustment",
                "group": "Minor Repair - Automatic",
                "price": 0,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-216",
                "name": "Wire Retaping",
                "group": "Minor Repair - Automatic",
                "price": 0,
                "labour": 299
            },
            {
                "id": "washing-machine-repair-rc-217",
                "name": "Washing machine jet service",
                "group": "Minor Repair - Automatic",
                "price": 856,
                "labour": 299
            }
        ]
    },
    "oven-repair": {
        "enabled": true,
        "title": "Microwave & Oven Rate Card",
        "labourNote": "Labour charges are extra where applicable and capped at ₹299 per appliance. All part prices include sourcing and conveyance.",
        "items": [
            {
                "id": "oven-repair-rc-1",
                "name": "Fuse 5 / 15 Amp",
                "group": "Power Unit",
                "price": 63,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-2",
                "name": "PCB New",
                "group": "Power Unit",
                "price": 2140,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-3",
                "name": "LVT",
                "group": "Power Unit",
                "price": 674,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-4",
                "name": "Keypad/Touchpad repair",
                "group": "Power Unit",
                "price": 1659,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-5",
                "name": "Power 3 Pin Plug Top",
                "group": "Power Unit",
                "price": 214,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-6",
                "name": "Power Cord",
                "group": "Power Unit",
                "price": 428,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-7",
                "name": "Selector Switch",
                "group": "Power Unit",
                "price": 674,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-8",
                "name": "Universal New PCB",
                "group": "Power Unit",
                "price": 2247,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-9",
                "name": "Switch Membrane replaced",
                "group": "Power Unit",
                "price": 1712,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-10",
                "name": "PCB Repair",
                "group": "Power Unit",
                "price": 1605,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-11",
                "name": "HV Capacitor",
                "group": "No Heating",
                "price": 696,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-12",
                "name": "Grill Heater",
                "group": "No Heating",
                "price": 803,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-13",
                "name": "HV Diode",
                "group": "No Heating",
                "price": 428,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-14",
                "name": "HV Transformer",
                "group": "No Heating",
                "price": 1819,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-15",
                "name": "Magnetron",
                "group": "No Heating",
                "price": 2140,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-16",
                "name": "Convection Heater",
                "group": "No Heating",
                "price": 920,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-17",
                "name": "Cavity sensor",
                "group": "No Heating",
                "price": 674,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-18",
                "name": "Door Latch",
                "group": "No Heating",
                "price": 674,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-19",
                "name": "Door Switch - Set of 3",
                "group": "No Heating",
                "price": 429,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-20",
                "name": "Fan Blade",
                "group": "No Heating",
                "price": 128,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-21",
                "name": "Fan Blade Metal",
                "group": "No Heating",
                "price": 428,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-22",
                "name": "HV Fuse",
                "group": "No Heating",
                "price": 321,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-23",
                "name": "Smart oven Grill Heater",
                "group": "No Heating",
                "price": 1873,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-24",
                "name": "Thermal Cut Off (TCO)",
                "group": "No Heating",
                "price": 428,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-25",
                "name": "Timer",
                "group": "No Heating",
                "price": 1070,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-26",
                "name": "Turn Table Motor",
                "group": "Noise Issue",
                "price": 749,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-27",
                "name": "Roller",
                "group": "Noise Issue",
                "price": 321,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-28",
                "name": "Fan Motor",
                "group": "Noise Issue",
                "price": 1017,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-29",
                "name": "Bulb Holder",
                "group": "Accessories",
                "price": 96,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-30",
                "name": "Mica Sheet",
                "group": "Accessories",
                "price": 268,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-31",
                "name": "Coupler",
                "group": "Accessories",
                "price": 246,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-32",
                "name": "Glass Turn table",
                "group": "Accessories",
                "price": 867,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-33",
                "name": "Door Hing",
                "group": "Accessories",
                "price": 428,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-34",
                "name": "Timer Knob",
                "group": "Accessories",
                "price": 128,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-35",
                "name": "Bulb with holder",
                "group": "Accessories",
                "price": 161,
                "labour": 0
            },
            {
                "id": "oven-repair-rc-36",
                "name": "Wire Retaping",
                "group": "Minor Repair Options",
                "price": 0,
                "labour": 299
            },
            {
                "id": "oven-repair-rc-37",
                "name": "Cavity Cleaning",
                "group": "Minor Repair Options",
                "price": 0,
                "labour": 299
            },
            {
                "id": "oven-repair-rc-38",
                "name": "Ventilation clean",
                "group": "Minor Repair Options",
                "price": 0,
                "labour": 299
            },
            {
                "id": "oven-repair-rc-39",
                "name": "Electrical Plug Adjustment",
                "group": "Minor Repair Options",
                "price": 0,
                "labour": 299
            },
            {
                "id": "oven-repair-rc-40",
                "name": "Body Cabinet Adjustment",
                "group": "Minor Repair Options",
                "price": 0,
                "labour": 299
            }
        ]
    },
    "hob-repair": {
        "enabled": true,
        "title": "Hob & Gas Stove Rate Card",
        "labourNote": "Labour charges are extra where applicable and capped at ₹399 per appliance. All part prices include sourcing and conveyance.",
        "items": [
            {
                "id": "hob-repair-rc-1",
                "name": "Gas Stove Pipe ( ISO Certified )",
                "group": "Gas Stove Repair",
                "price": 250,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-2",
                "name": "Minor Repair - Knob Adjustment",
                "group": "Gas Stove Repair",
                "price": 342,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-3",
                "name": "Minor Repair - Pipe Adjustment",
                "group": "Gas Stove Repair",
                "price": 342,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-4",
                "name": "Minor Repair - Wire Adjustment",
                "group": "Gas Stove Repair",
                "price": 342,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-5",
                "name": "Minor Repair - Burner Block",
                "group": "Gas Stove Repair",
                "price": 342,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-6",
                "name": "Small Brass Burner (<67 mm) - Stove",
                "group": "Gas Stove Repair",
                "price": 250,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-7",
                "name": "Medium Brass Burner (<78mm) - Stove",
                "group": "Gas Stove Repair",
                "price": 334,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-8",
                "name": "Large Brass Burner (<84mm) - Stove",
                "group": "Gas Stove Repair",
                "price": 417,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-9",
                "name": "Jumbo Brass Burner (<92mm) - Stove",
                "group": "Gas Stove Repair",
                "price": 501,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-10",
                "name": "Small Mixing tube (<78 mm) - Stove",
                "group": "Gas Stove Repair",
                "price": 223,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-11",
                "name": "Large/Jumbo Mixing tube (<92mm) - Stove",
                "group": "Gas Stove Repair",
                "price": 334,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-12",
                "name": "Auto Ignition Mixing tube - Stove",
                "group": "Gas Stove Repair",
                "price": 417,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-13",
                "name": "Brass / Cast Iron Gas Valve - Stove",
                "group": "Gas Stove Repair",
                "price": 334,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-14",
                "name": "Aluminium Gas Valve - Stove",
                "group": "Gas Stove Repair",
                "price": 835,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-15",
                "name": "Auto Ignition Gas Valve - Stove",
                "group": "Gas Stove Repair",
                "price": 974,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-16",
                "name": "Cast Iron L Nozzle - Stove",
                "group": "Gas Stove Repair",
                "price": 83,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-17",
                "name": "Brass L Nozzle - Stove",
                "group": "Gas Stove Repair",
                "price": 139,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-18",
                "name": "Mixing tube nut - Stove",
                "group": "Gas Stove Repair",
                "price": 223,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-19",
                "name": "Leg Set Rubber - Stove",
                "group": "Gas Stove Repair",
                "price": 83,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-20",
                "name": "Leg Set Metal - Stove",
                "group": "Gas Stove Repair",
                "price": 139,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-21",
                "name": "Pan support grill / stand - Stove",
                "group": "Gas Stove Repair",
                "price": 195,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-22",
                "name": "Deep tray plate - Stove",
                "group": "Gas Stove Repair",
                "price": 139,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-23",
                "name": "Jet - Stove",
                "group": "Gas Stove Repair",
                "price": 27,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-24",
                "name": "Minor repair (Jet stove)",
                "group": "Gas Stove Repair",
                "price": 439,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-25",
                "name": "L Nozzle - Hob",
                "group": "Hob Repair",
                "price": 417,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-26",
                "name": "Gas Valve - common - Hob",
                "group": "Hob Repair",
                "price": 835,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-27",
                "name": "Gas Valve - dual output - Hob",
                "group": "Hob Repair",
                "price": 3478,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-28",
                "name": "Bandy Tube Pipe - Hob",
                "group": "Hob Repair",
                "price": 334,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-29",
                "name": "Assembly / Distribution Main Pipe - Hob",
                "group": "Hob Repair",
                "price": 974,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-30",
                "name": "Deep tray plate - Hob",
                "group": "Hob Repair",
                "price": 223,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-31",
                "name": "Microswitch",
                "group": "Hob Repair",
                "price": 167,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-32",
                "name": "Auto-ignition wire - Hob",
                "group": "Hob Repair",
                "price": 167,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-33",
                "name": "Universal Ignition wire - Hob",
                "group": "Hob Repair",
                "price": 223,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-34",
                "name": "Generator",
                "group": "Hob Repair",
                "price": 417,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-35",
                "name": "Battery 1.5VDC",
                "group": "Hob Repair",
                "price": 111,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-36",
                "name": "Battery Box",
                "group": "Hob Repair",
                "price": 223,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-37",
                "name": "Microswitch set",
                "group": "Hob Repair",
                "price": 1113,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-38",
                "name": "Small Burner - Indian - Hob",
                "group": "Hob Repair",
                "price": 974,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-39",
                "name": "Medium Burner - Indian - Hob",
                "group": "Hob Repair",
                "price": 2643,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-40",
                "name": "MTR Burner - Indian - Hob",
                "group": "Hob Repair",
                "price": 2643,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-41",
                "name": "TR Burner - Indian - Hob",
                "group": "Hob Repair",
                "price": 3895,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-42",
                "name": "Small Burner - Italian - Hob",
                "group": "Hob Repair",
                "price": 1669,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-43",
                "name": "Medium Burner - Italian - Hob",
                "group": "Hob Repair",
                "price": 2504,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-44",
                "name": "MTR Burner - Italian - Hob",
                "group": "Hob Repair",
                "price": 2643,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-45",
                "name": "TR Burner - Italian - Hob",
                "group": "Hob Repair",
                "price": 2643,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-46",
                "name": "Medium Burner Ring cap - Indian - Hob",
                "group": "Hob Repair",
                "price": 1947,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-47",
                "name": "Small Burner Ring Cap - Indian - Hob",
                "group": "Hob Repair",
                "price": 974,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-48",
                "name": "MTR Ring Cap - Indian - Hob",
                "group": "Hob Repair",
                "price": 2087,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-49",
                "name": "TR Ring Cap - Indian - Hob",
                "group": "Hob Repair",
                "price": 3338,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-50",
                "name": "Small Burner Ring Cap - Italian - Hob",
                "group": "Hob Repair",
                "price": 1947,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-51",
                "name": "Medium Burner Ring cap - Italian - Hob",
                "group": "Hob Repair",
                "price": 2504,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-52",
                "name": "MTR Ring Cap - Italian - Hob",
                "group": "Hob Repair",
                "price": 2643,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-53",
                "name": "TR Ring Cap - Italian - Hob",
                "group": "Hob Repair",
                "price": 3338,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-54",
                "name": "Small Mixing tube - Hob",
                "group": "Hob Repair",
                "price": 223,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-55",
                "name": "Medium Mixing tube - Hob",
                "group": "Hob Repair",
                "price": 334,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-56",
                "name": "MTR Mixing tube - Hob",
                "group": "Hob Repair",
                "price": 334,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-57",
                "name": "TR Mixing tube - Hob",
                "group": "Hob Repair",
                "price": 334,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-58",
                "name": "Jet - Hob",
                "group": "Hob Repair",
                "price": 33,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-59",
                "name": "Large jet - Hob",
                "group": "Hob Repair",
                "price": 50,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-60",
                "name": "Beyond (Brand) Hob Installation and Demo",
                "group": "Hob Repair",
                "price": 534,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-61",
                "name": "Minor repair (Jet hob)",
                "group": "Hob Repair",
                "price": 449,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-62",
                "name": "Plastic Knob",
                "group": "Accessories",
                "price": 42,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-63",
                "name": "Metal knob",
                "group": "Accessories",
                "price": 139,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-64",
                "name": "Flexible Gas Pipe 1.5 meter",
                "group": "Accessories",
                "price": 473,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-65",
                "name": "LPG to PNG Converter per burner",
                "group": "Accessories",
                "price": 334,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-66",
                "name": "Knob Dial",
                "group": "Accessories",
                "price": 28,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-67",
                "name": "Hob Deep Steam Service - 2 Burner",
                "group": "Service",
                "price": 587,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-68",
                "name": "Hob Deep Steam Service - 3 Burner",
                "group": "Service",
                "price": 641,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-69",
                "name": "Hob Deep Steam Service - 4 Burner",
                "group": "Service",
                "price": 694,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-70",
                "name": "Gas Stove Deep Steam Service - 2 Burner",
                "group": "Service",
                "price": 427,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-71",
                "name": "Gas Stove Deep Steam Service - 3 Burner",
                "group": "Service",
                "price": 427,
                "labour": 0
            },
            {
                "id": "hob-repair-rc-72",
                "name": "Gas Stove Deep Steam Service - 4 Burner",
                "group": "Service",
                "price": 480,
                "labour": 0
            }
        ]
    },
    "water-purifier-repair": {
        "enabled": true,
        "title": "Water Purifier (RO) Rate Card",
        "labourNote": "Labour charges are extra where applicable and capped at ₹299 per appliance. All part prices include sourcing and conveyance.",
        "items": [
            {
                "id": "water-purifier-repair-rc-1",
                "name": "NATIVE Essential Kit (without RO Membrane) 10\"",
                "group": "Native Consumables",
                "price": 1692,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-2",
                "name": "NATIVE Kit (without membrane) - 8\" Nano",
                "group": "Native Consumables",
                "price": 1692,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-3",
                "name": "NATIVE Pre-Filter 10\"",
                "group": "Native Consumables",
                "price": 268,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-4",
                "name": "NATIVE Kit - 8\" Nano",
                "group": "Native Consumables",
                "price": 4174,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-5",
                "name": "NATIVE Kit (without pre filter) - 8\" Nano",
                "group": "Native Consumables",
                "price": 3810,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-6",
                "name": "NATIVE Kit (without membrane & pre filter) - 8\"",
                "group": "Native Consumables",
                "price": 1424,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-7",
                "name": "NATIVE Sediment Filter 10\"",
                "group": "Native Consumables",
                "price": 428,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-8",
                "name": "NATIVE Pre-Carbon Filter 10\"",
                "group": "Native Consumables",
                "price": 749,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-9",
                "name": "NATIVE Post Carbon 10\"(Health Booster)",
                "group": "Native Consumables",
                "price": 963,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-10",
                "name": "NATIVE Post Carbon Filter 4\"",
                "group": "Native Consumables",
                "price": 375,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-11",
                "name": "NATIVE Sediment Filter 8\" nano",
                "group": "Native Consumables",
                "price": 567,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-12",
                "name": "NATIVE Pre-carbon Filter 8\" nano",
                "group": "Native Consumables",
                "price": 797,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-13",
                "name": "NATIVE RO Membrane 8\" nano",
                "group": "Native Consumables",
                "price": 2707,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-14",
                "name": "NATIVE Threaded/Yarn Pre-filter 9\"",
                "group": "Native Consumables",
                "price": 268,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-15",
                "name": "NATIVE Mineral Cartridge 4\"",
                "group": "Native Consumables",
                "price": 401,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-16",
                "name": "NATIVE UF Filter 8\"",
                "group": "Native Consumables",
                "price": 642,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-17",
                "name": "NATIVE UF filter 4\"",
                "group": "Native Consumables",
                "price": 647,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-18",
                "name": "NATIVE Alkaline Cartridge 4\"",
                "group": "Native Consumables",
                "price": 535,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-19",
                "name": "NATIVE Booster Pump 75 GPD",
                "group": "Native Consumables",
                "price": 2862,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-20",
                "name": "NATIVE SMPS Adapter",
                "group": "Native Consumables",
                "price": 1231,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-21",
                "name": "NATIVE Booster Pump 100 GPD",
                "group": "Native Consumables",
                "price": 2862,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-22",
                "name": "NATIVE Membrane housing",
                "group": "Native Consumables",
                "price": 401,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-23",
                "name": "NATIVE Alkaline Charger 10”",
                "group": "Native Consumables",
                "price": 1407,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-24",
                "name": "Native Ball Diverter",
                "group": "Native Consumables",
                "price": 380,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-25",
                "name": "NATIVE Alkaline Charger 4”",
                "group": "Native Consumables",
                "price": 540,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-26",
                "name": "NATIVE Flow Restrictor 450",
                "group": "Native Consumables",
                "price": 268,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-27",
                "name": "NATIVE Booster Kit",
                "group": "Native Consumables",
                "price": 2140,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-28",
                "name": "NATIVE Flush SV",
                "group": "Native Consumables",
                "price": 412,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-29",
                "name": "NATIVE Dispensing SV",
                "group": "Native Consumables",
                "price": 498,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-30",
                "name": "NATIVE Float Assembly",
                "group": "Native Consumables",
                "price": 348,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-31",
                "name": "NATIVE Low Pressure Switch",
                "group": "Native Consumables",
                "price": 332,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-32",
                "name": "NATIVE Pressure Enhancing Kit",
                "group": "Native Consumables",
                "price": 2194,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-33",
                "name": "NATIVE Pre-Filter Housing with Spun 10\"",
                "group": "Native Consumables",
                "price": 567,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-34",
                "name": "NATIVE Pressure Reducing Valve",
                "group": "Native Consumables",
                "price": 808,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-35",
                "name": "NATIVE Universal MLT Candle 9\"",
                "group": "Native Consumables",
                "price": 305,
                "labour": 0
            },
            {
                "id": "water-purifier-repair-rc-36",
                "name": "NATIVE Stem Elbow",
                "group": "Native Consumables",
                "price": 21,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-37",
                "name": "NATIVE Pre-Filter Housing 10\"",
                "group": "Native Consumables",
                "price": 856,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-38",
                "name": "NATIVE Flow Restrictor 300",
                "group": "Native Consumables",
                "price": 268,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-39",
                "name": "Native Universal CTO 10\"",
                "group": "Native Consumables",
                "price": 353,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-40",
                "name": "Native Universal Dual Cartridge",
                "group": "Native Consumables",
                "price": 278,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-41",
                "name": "NATIVE Universal UTC (Under-the-counter) kit",
                "group": "Native Consumables",
                "price": 4174,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-42",
                "name": "NATIVE DC Jack",
                "group": "Native Consumables",
                "price": 54,
                "labour": 0
            },
            {
                "id": "water-purifier-repair-rc-43",
                "name": "NATIVE Female Connector",
                "group": "Native Consumables",
                "price": 54,
                "labour": 0
            },
            {
                "id": "water-purifier-repair-rc-44",
                "name": "NATIVE M1 Tap",
                "group": "Native Consumables",
                "price": 428,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-45",
                "name": "NATIVE Core Kit (without Post Carbon) 10\"",
                "group": "Native Consumables",
                "price": 3639,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-46",
                "name": "NATIVE Complete Kit 10\"",
                "group": "Native Consumables",
                "price": 4174,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-47",
                "name": "NATIVE RO membrane - <3000 TDS",
                "group": "Native Consumables",
                "price": 2729,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-48",
                "name": "Water purifier installation",
                "group": "Servicing/Installation",
                "price": 161,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-49",
                "name": "Water purifier uninstallation",
                "group": "Servicing/Installation",
                "price": 107,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-50",
                "name": "UTC installation",
                "group": "Servicing/Installation",
                "price": 375,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-51",
                "name": "Minor Repair - Joint / Connector Tightening",
                "group": "Servicing/Installation",
                "price": 54,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-52",
                "name": "Minor Repair - Wire / Sensor Adjustment",
                "group": "Servicing/Installation",
                "price": 54,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-53",
                "name": "Minor Repair - RO Reset",
                "group": "Servicing/Installation",
                "price": 54,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-54",
                "name": "Minor Repair - Filter / Tank Cleaning",
                "group": "Servicing/Installation",
                "price": 54,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-55",
                "name": "UV Model Clamp for Classic Bowl",
                "group": "UV Spares",
                "price": 214,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-56",
                "name": "UV Model NYLON Pipe (1/2 Inch size per Meter)",
                "group": "UV Spares",
                "price": 107,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-57",
                "name": "UV Model Pipe PL4 pipe & PL6 pipe (1/4 & 5/16 inch per meter)",
                "group": "UV Spares",
                "price": 32,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-58",
                "name": "UV Model 10 inch Pre Filter Thread Type for bowl Set (8'' ~ 10\")",
                "group": "UV Spares",
                "price": 426,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-59",
                "name": "UV Model ON/OFF switch",
                "group": "UV Spares",
                "price": 159,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-60",
                "name": "UV Model (Post Carbon Filter 4 ~ 6 inches )",
                "group": "UV Spares",
                "price": 266,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-61",
                "name": "UV Model Nozzle",
                "group": "UV Spares",
                "price": 107,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-62",
                "name": "UV Model PR Sensor (Purity Sensor)",
                "group": "UV Spares",
                "price": 533,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-63",
                "name": "UV Model Classic Bowl/ Pre Filter Housing without Filter (8~ 10 inches)",
                "group": "UV Spares",
                "price": 854,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-64",
                "name": "UV Model Catridge/Candle/In line Sediment Filter",
                "group": "UV Spares",
                "price": 640,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-65",
                "name": "UV Model PHOTORESISTOR HARNESS ASSY (PR Purity Sensor)",
                "group": "UV Spares",
                "price": 653,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-66",
                "name": "UV Model Classic Bowl Complete set (Bowl + Filter + Clamp fitting + Screw + Nozzle + Teflon Tape)",
                "group": "UV Spares",
                "price": 801,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-67",
                "name": "UV Chamber 6\" (Heavy duty/280~350 gms)",
                "group": "UV Spares",
                "price": 856,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-68",
                "name": "UV Chamber 10'' (Stainless steel)",
                "group": "UV Spares",
                "price": 1070,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-69",
                "name": "UV Lamp 6'' (4 Watt)",
                "group": "UV Spares",
                "price": 480,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-70",
                "name": "UV Model Solenoid Valve 1 side THREAD",
                "group": "UV Spares",
                "price": 373,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-71",
                "name": "UV Lamp 10'' (8 Watt)",
                "group": "UV Spares",
                "price": 587,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-72",
                "name": "UV Model Pre/Post Carbon Filter (8~10 Inches)",
                "group": "UV Spares",
                "price": 373,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-73",
                "name": "UV lamp 11 watts- 8\" (OSRAM - PHILIPS)",
                "group": "UV Spares",
                "price": 427,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-74",
                "name": "UV Model UF Filter (4~6 Inches)",
                "group": "UV Spares",
                "price": 320,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-75",
                "name": "UV Model Dual Compact Block Filter",
                "group": "UV Spares",
                "price": 480,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-76",
                "name": "UV Model Classic Bowl w/o Filter (8~ 10'')",
                "group": "UV Spares",
                "price": 427,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-77",
                "name": "UV Model UF Filter (8 - 10Inches)",
                "group": "UV Spares",
                "price": 534,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-78",
                "name": "Pre- Filter Housing Clamp",
                "group": "Generic Spares",
                "price": 54,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-79",
                "name": "Non-Branded SLX Solenoid Valve",
                "group": "Generic Spares",
                "price": 375,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-80",
                "name": "Carbon Block Filter 10\" (UTC model)",
                "group": "Generic Spares",
                "price": 268,
                "labour": 0
            },
            {
                "id": "water-purifier-repair-rc-81",
                "name": "Carbon Block Cartidge (UV)",
                "group": "Generic Spares",
                "price": 214,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-82",
                "name": "Pre-Filter Housing",
                "group": "Generic Spares",
                "price": 480,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-83",
                "name": "Alkaline Filter",
                "group": "Generic Spares",
                "price": 1390,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-84",
                "name": "Carbon Block Filter 20\" (commercial RO)",
                "group": "Generic Spares",
                "price": 749,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-85",
                "name": "Spun filter 20\" (commercial RO)",
                "group": "Generic Spares",
                "price": 535,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-86",
                "name": "Mineral Filter( 8-10inch)",
                "group": "Generic Spares",
                "price": 396,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-87",
                "name": "Mineral Filter( 4-6inch)",
                "group": "Generic Spares",
                "price": 320,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-88",
                "name": "Pressure Enhancing kit",
                "group": "Generic Spares",
                "price": 1605,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-89",
                "name": "Bowl elbow",
                "group": "Generic Spares",
                "price": 21,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-90",
                "name": "Pipe Connector",
                "group": "Generic Spares",
                "price": 27,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-91",
                "name": "T Joint Connector",
                "group": "Generic Spares",
                "price": 21,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-92",
                "name": "PIPE/MTR",
                "group": "Generic Spares",
                "price": 32,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-93",
                "name": "Motor elbow",
                "group": "Generic Spares",
                "price": 27,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-94",
                "name": "Normal TAP",
                "group": "Generic Spares",
                "price": 203,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-95",
                "name": "Bul ket In /Out",
                "group": "Generic Spares",
                "price": 27,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-96",
                "name": "Micro With Float Complete",
                "group": "Generic Spares",
                "price": 159,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-97",
                "name": "Faucet TAP utc",
                "group": "Generic Spares",
                "price": 480,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-98",
                "name": "Gate( way) valve connector - Diverter (inlet Ball Valve)",
                "group": "Generic Spares",
                "price": 213,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-99",
                "name": "High Pressure Switch",
                "group": "Generic Spares",
                "price": 213,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-100",
                "name": "MICRO SWITCH",
                "group": "Generic Spares",
                "price": 106,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-101",
                "name": "Pressure Tank",
                "group": "Generic Spares",
                "price": 3530,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-102",
                "name": "NRV",
                "group": "Generic Spares",
                "price": 159,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-103",
                "name": "Flow Restrictor",
                "group": "Generic Spares",
                "price": 214,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-104",
                "name": "TDS Controller",
                "group": "Generic Spares",
                "price": 213,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-105",
                "name": "Float Valve",
                "group": "Generic Spares",
                "price": 159,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-106",
                "name": "Heavy Pre-Filter Housing",
                "group": "Generic Spares",
                "price": 748,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-107",
                "name": "Low Pressure Switch",
                "group": "Generic Spares",
                "price": 320,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-108",
                "name": "Filter Housing",
                "group": "Generic Spares",
                "price": 373,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-109",
                "name": "Flush Valve",
                "group": "Generic Spares",
                "price": 213,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-110",
                "name": "Diode Valve",
                "group": "Generic Spares",
                "price": 320,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-111",
                "name": "Cabinet/body RO",
                "group": "Generic Spares",
                "price": 1283,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-112",
                "name": "Antiscalant tablets(pack of 8 )",
                "group": "Generic Spares",
                "price": 213,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-113",
                "name": "UV Chamber",
                "group": "Generic Spares",
                "price": 854,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-114",
                "name": "Pressure Reducer valve with Pressure guage",
                "group": "Generic Spares",
                "price": 749,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-115",
                "name": "UTC Body",
                "group": "Generic Spares",
                "price": 482,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-116",
                "name": "Stand wall mount",
                "group": "Generic Spares",
                "price": 428,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-117",
                "name": "New Wire Harness",
                "group": "Generic Spares",
                "price": 321,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-118",
                "name": "RO Membrane <3000 TDS",
                "group": "Generic Spares",
                "price": 1605,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-119",
                "name": "Pre Filter 10\"",
                "group": "Generic Spares",
                "price": 214,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-120",
                "name": "Sediment Filter 10\"",
                "group": "Generic Spares",
                "price": 428,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-121",
                "name": "Pre Carbon Filter 10\"",
                "group": "Generic Spares",
                "price": 589,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-122",
                "name": "Post Carbon Filter 8\"",
                "group": "Generic Spares",
                "price": 268,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-123",
                "name": "Regular Service 10'' without pre-filter",
                "group": "Generic Spares",
                "price": 964,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-124",
                "name": "Regular Service 10''",
                "group": "Generic Spares",
                "price": 1070,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-125",
                "name": "Full service 10'' without pre-filter",
                "group": "Generic Spares",
                "price": 2676,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-126",
                "name": "Full Service 8\" Nano without pre-filter",
                "group": "Generic Spares",
                "price": 2140,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-127",
                "name": "Regular Service 8\" Nano",
                "group": "Generic Spares",
                "price": 1070,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-128",
                "name": "Pre Carbon filter 8\" Nano",
                "group": "Generic Spares",
                "price": 373,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-129",
                "name": "Sediment filter 8\" Nano",
                "group": "Generic Spares",
                "price": 373,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-130",
                "name": "Full Service 8\" Nano",
                "group": "Generic Spares",
                "price": 2247,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-131",
                "name": "Regular Service 8\" Nano without pre-filter",
                "group": "Generic Spares",
                "price": 963,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-132",
                "name": "Membrane 8\" Nano",
                "group": "Generic Spares",
                "price": 1284,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-133",
                "name": "Full Service 10''",
                "group": "Generic Spares",
                "price": 2890,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-134",
                "name": "Universal Wall Mount Stand",
                "group": "Generic Spares",
                "price": 642,
                "labour": 0
            },
            {
                "id": "water-purifier-repair-rc-135",
                "name": "PCB Repair",
                "group": "Generic Electrical Parts",
                "price": 1283,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-136",
                "name": "BOOSTER PUMP 75GPD~100 GPD",
                "group": "Generic Electrical Parts",
                "price": 1925,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-137",
                "name": "UV-CHOKE",
                "group": "Generic Electrical Parts",
                "price": 320,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-138",
                "name": "SMPS 24v/36v",
                "group": "Generic Electrical Parts",
                "price": 641,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-139",
                "name": "UV-LAMP/TUBE (Watt 8/11)",
                "group": "Generic Electrical Parts",
                "price": 428,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-140",
                "name": "Booster pump 100 GPD",
                "group": "Generic Electrical Parts",
                "price": 1925,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-141",
                "name": "WIRING HARNESS",
                "group": "Generic Electrical Parts",
                "price": 320,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-142",
                "name": "Aquaguard Doctor Aqua Kit",
                "group": "Aquaguard Spares",
                "price": 4815,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-143",
                "name": "Aquaguard Magna Kit",
                "group": "Aquaguard Spares",
                "price": 4815,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-144",
                "name": "Aquaguard Carbon Filter",
                "group": "Aquaguard Spares",
                "price": 910,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-145",
                "name": "Aquaguard Enhance Model Kit",
                "group": "Aquaguard Spares",
                "price": 4681,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-146",
                "name": "Aquaguard Model- Dual Compact Block Filter",
                "group": "Aquaguard Spares",
                "price": 963,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-147",
                "name": "Aquaguard HD Model Cartridge",
                "group": "Aquaguard Spares",
                "price": 213,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-148",
                "name": "Aquaguard PCB",
                "group": "Aquaguard Spares",
                "price": 2138,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-149",
                "name": "Aquaguard INOVA Model PCB",
                "group": "Aquaguard Spares",
                "price": 2139,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-150",
                "name": "Aquaguard Purity Sensor",
                "group": "Aquaguard Spares",
                "price": 534,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-151",
                "name": "Aquaguard Crystal/Compact/Classic/Booster Model PCB",
                "group": "Aquaguard Spares",
                "price": 1711,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-152",
                "name": "Aquaguard Aquaflo DX Model PCB",
                "group": "Aquaguard Spares",
                "price": 2994,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-153",
                "name": "Aquaguard UV Lamp 11 watts (10\")",
                "group": "Aquaguard Spares",
                "price": 748,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-154",
                "name": "Aquaguard Enhance Model Sediment Filter",
                "group": "Aquaguard Spares",
                "price": 562,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-155",
                "name": "Aquaguard Threaded Pre-Filter",
                "group": "Aquaguard Spares",
                "price": 321,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-156",
                "name": "Aquaguard Classic Model Bowl without Filter",
                "group": "Aquaguard Spares",
                "price": 696,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-157",
                "name": "Aquaguard Model ON/OFF switch",
                "group": "Aquaguard Spares",
                "price": 214,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-158",
                "name": "Aquaguard Enhance Model Pre Carbon Filter",
                "group": "Aquaguard Spares",
                "price": 641,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-159",
                "name": "Aquaguard Enhance Model UF Filter 4\"",
                "group": "Aquaguard Spares",
                "price": 854,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-160",
                "name": "Aquaguard Enhance Model Post Carbon Filter",
                "group": "Aquaguard Spares",
                "price": 427,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-161",
                "name": "Aquaguard Prime/Maxima Model Sediment Filter",
                "group": "Aquaguard Spares",
                "price": 641,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-162",
                "name": "Aquaguard Enhance Model Mineral Filter 4\"",
                "group": "Aquaguard Spares",
                "price": 587,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-163",
                "name": "Aquaguard Prime/Maxima Model Pre-Carbon Filter",
                "group": "Aquaguard Spares",
                "price": 748,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-164",
                "name": "Aquaguard Prime/Maxima Model UF Filter 4\"",
                "group": "Aquaguard Spares",
                "price": 427,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-165",
                "name": "Aquaguard Prime/Maxima Model Post Carbon Filter",
                "group": "Aquaguard Spares",
                "price": 375,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-166",
                "name": "Aquaguard Booster Pump",
                "group": "Aquaguard Spares",
                "price": 3209,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-167",
                "name": "Aquaguard Prime/Maxima Model PCB",
                "group": "Aquaguard Spares",
                "price": 1764,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-168",
                "name": "Aquaguard Nrich Model Kit",
                "group": "Aquaguard Spares",
                "price": 4815,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-169",
                "name": "Aquaguard Classic Model Kit",
                "group": "Aquaguard Spares",
                "price": 3210,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-170",
                "name": "Aquaguard Magna Model Kit",
                "group": "Aquaguard Spares",
                "price": 4983,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-171",
                "name": "Aquaguard Heavy Metal Remover Catridge",
                "group": "Aquaguard Spares",
                "price": 1926,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-172",
                "name": "Aquaguard Magna/Nrich/Classic/Superb Model Kit",
                "group": "Aquaguard Spares",
                "price": 3585,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-173",
                "name": "Aquaguard Candle Filter",
                "group": "Aquaguard Spares",
                "price": 482,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-174",
                "name": "Aquaguard Solenoid Valve",
                "group": "Aquaguard Spares",
                "price": 482,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-175",
                "name": "Aquaguard RO+UV-- DR AG MAGNA RO KIT (MAGNA ENRICH & NANO New RO Model)",
                "group": "Aquaguard Spares",
                "price": 4895,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-176",
                "name": "Aquaguard Carbon Block Assembly",
                "group": "Aquaguard Spares",
                "price": 910,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-177",
                "name": "Aquaguard UV Model 50 MAGIC FILTER ASSY",
                "group": "Aquaguard Spares",
                "price": 696,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-178",
                "name": "Aquaguard Dr AG Compact Carbon Block Assembly",
                "group": "Aquaguard Spares",
                "price": 963,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-179",
                "name": "Aquaguard Dx Filter Dual Cartridge",
                "group": "Aquaguard Spares",
                "price": 1284,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-180",
                "name": "Aquaguard Diaphram Pump BP-2000",
                "group": "Aquaguard Spares",
                "price": 3745,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-181",
                "name": "Aquaguard Atom Model Post Carbon Assembly",
                "group": "Aquaguard Spares",
                "price": 161,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-182",
                "name": "Aquaguard RO+UV-- NANO RO KIT without CHip (NANO, ENRICH & MagnaModel)",
                "group": "Aquaguard Spares",
                "price": 3853,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-183",
                "name": "Aquaguard RO-- MEMBRANE FILTER ASSY - REVIVA SPARE",
                "group": "Aquaguard Spares",
                "price": 5350,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-184",
                "name": "Aquaguard RO+UV-- ENHANCE RO KIT W/O BIOTRON (REVIVA & ENHANCE Model )",
                "group": "Aquaguard Spares",
                "price": 4574,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-185",
                "name": "Aquaguard UV Model HD i FILTER ASSY NEW",
                "group": "Aquaguard Spares",
                "price": 562,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-186",
                "name": "Aquaguard UV Model HCCB CATRIDGE ASSY (NANO)- 5/16\"",
                "group": "Aquaguard Spares",
                "price": 910,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-187",
                "name": "Aquaguard UV Model DUST FREE Carbon Block Assy",
                "group": "Aquaguard Spares",
                "price": 1498,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-188",
                "name": "Aquaguard UV Model HD FILTER CATRIDGE / I FILTER ASSEMBLEY NEW",
                "group": "Aquaguard Spares",
                "price": 1124,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-189",
                "name": "Aquaguard UV Model UF FIlter (Micro FIlter 4 ~ 6 INCH)",
                "group": "Aquaguard Spares",
                "price": 1231,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-190",
                "name": "Aquaguard UV Model PRE SILVER CARBON FILTER ASSY",
                "group": "Aquaguard Spares",
                "price": 1338,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-191",
                "name": "Aquaguard RO+UV HCCB CART ASSY MAGNA PL6 ORIGA",
                "group": "Aquaguard Spares",
                "price": 4983,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-192",
                "name": "Aquaguard RO+UV-- DR AG GENEUS UTC RO KIT (PM)",
                "group": "Aquaguard Spares",
                "price": 4895,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-193",
                "name": "Aquaguard RO+UV UV LAMP Assy",
                "group": "Aquaguard Spares",
                "price": 1156,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-194",
                "name": "Aquaguard RO+UV-- AG REVIVA NXT RO EA KIT (PM)",
                "group": "Aquaguard Spares",
                "price": 4815,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-195",
                "name": "Aquaguard RO+UV Dr AQUAGUARD MAGNA RO KIT (EA)",
                "group": "Aquaguard Spares",
                "price": 4815,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-196",
                "name": "AQUAGUARD AG GENEUS DX KIT PL6(GWPMGNSDM00050)",
                "group": "Aquaguard Spares",
                "price": 5350,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-197",
                "name": "AQUAGUARD AC/DC ADAPTOR PCB ASSY (GWPMREVIV00295)",
                "group": "Aquaguard Spares",
                "price": 1685,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-198",
                "name": "AQUAGUARD DISPLAY PCB WITH HARNESS",
                "group": "Aquaguard Spares",
                "price": 3371,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-199",
                "name": "AGUAGUARD AG SUPERB EA RO KIT (GWPMSUPRO00050)",
                "group": "Aquaguard Spares",
                "price": 4815,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-200",
                "name": "AQUAGUARD Carbon Block - AG Neo(GWPMAGNEO10055)",
                "group": "Aquaguard Spares",
                "price": 963,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-201",
                "name": "AQUAGUARD Display PCB(GWPMDCLPE10415)",
                "group": "Aquaguard Spares",
                "price": 1156,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-202",
                "name": "AQUAGUARD Dr. AG GENEUS RO KIT PL6(GWPMDRGNS60050)",
                "group": "Aquaguard Spares",
                "price": 5350,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-203",
                "name": "AQUAGUARD CRYSTAL PLUS UV KIT (GWPMCTLPL00050)",
                "group": "Aquaguard Spares",
                "price": 1439,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-204",
                "name": "AQUAGUARD DIVERTER VALVE",
                "group": "Aquaguard Spares",
                "price": 427,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-205",
                "name": "AQUAGUARD GEAR PUMP(GWPMDRBTR00575)",
                "group": "Aquaguard Spares",
                "price": 2408,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-206",
                "name": "AQUAGUARD EP 8 ULKA / CP5 PUMP(GWPMCLBOO00575)",
                "group": "Aquaguard Spares",
                "price": 2568,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-207",
                "name": "AQUAGUARD HEPTATURE CATRIDGE Carbon Block Assy",
                "group": "Aquaguard Spares",
                "price": 1011,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-208",
                "name": "AQUAGUARD MAIN PCB (WOB) DR AG CLASSIC+",
                "group": "Aquaguard Spares",
                "price": 2943,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-209",
                "name": "AQUAGUARD DR. AG MAGNA RO KIT PL4(GWPMDRMRU00050)",
                "group": "Aquaguard Spares",
                "price": 4815,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-210",
                "name": "AQUAGUARD MAGIC FILTER ASSY(GWPMENHUV10060)",
                "group": "Aquaguard Spares",
                "price": 696,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-211",
                "name": "AQUAGUARD MAIN PCB - DR AG CLASSIC(GWPMDRCLN00246)",
                "group": "Aquaguard Spares",
                "price": 2408,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-212",
                "name": "AQUAGUARD Dr. AG CLASSIC + UV KIT(GWPMDRCLP00050)",
                "group": "Aquaguard Spares",
                "price": 1819,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-213",
                "name": "AQUAGUARD MASTER HARNESS ASSY GENEUS",
                "group": "Aquaguard Spares",
                "price": 326,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-214",
                "name": "AQUAGUARD POWER SUPPLY 12VDC/1.7A (SOCKET MOUNT)",
                "group": "Aquaguard Spares",
                "price": 1685,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-215",
                "name": "AQUAGUARD NEW INFINITI PCB ASSLY(GWPMINFTI00246)",
                "group": "Aquaguard Spares",
                "price": 2247,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-216",
                "name": "AQUAGUARD REVIVA NXT EA UV KIT (GWPMRNUVE00050)",
                "group": "Aquaguard Spares",
                "price": 1819,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-217",
                "name": "AQUAGUARD POWER ADAPTOR ASSY WITH TORROID",
                "group": "Aquaguard Spares",
                "price": 1284,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-218",
                "name": "AQUAGUARD RO-- ACTIVE COPPER MAXX CATRIDGE",
                "group": "Aquaguard Spares",
                "price": 589,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-219",
                "name": "AQUAGUARD NEW CLASSIC - PCB ASSY(GWPMCLASI20246)",
                "group": "Aquaguard Spares",
                "price": 2033,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-220",
                "name": "AQUAGUARD RO-- MEMBRANE FILTER ASSY - REVIVA",
                "group": "Aquaguard Spares",
                "price": 2675,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-221",
                "name": "AQUAGUARD RO+UV AG SUPERB UTC RO KIT",
                "group": "Aquaguard Spares",
                "price": 4360,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-222",
                "name": "AQUAGUARD RO+UV DR AG MAGNA RO + UV NXT KIT EA",
                "group": "Aquaguard Spares",
                "price": 4815,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-223",
                "name": "AQUAGUARD RO+UV UV LAMP Assy(GWPMCLASI00380)",
                "group": "Aquaguard Spares",
                "price": 583,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-224",
                "name": "AQUAGUARD Catridge for Miracle Heavy Metal Remover",
                "group": "Aquaguard Spares",
                "price": 963,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-225",
                "name": "AQUAGUARD RO+UV-- AG CLASSIC +EA UV KIT",
                "group": "Aquaguard Spares",
                "price": 2167,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-226",
                "name": "AQUAGUARD RO+UV-- AG CLASSIC + EA UV KIT",
                "group": "Aquaguard Spares",
                "price": 2729,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-227",
                "name": "AQUAGUARD RO+UV-- AG ENHANCE UV KIT",
                "group": "Aquaguard Spares",
                "price": 1899,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-228",
                "name": "AQUAGUARD RO+UV-- DR AG GENEUS UTC RO KIT",
                "group": "Aquaguard Spares",
                "price": 4815,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-229",
                "name": "AQUAGUARD RO+UV-- ENHANCE RO KIT (GWPMENHNC00050)",
                "group": "Aquaguard Spares",
                "price": 4681,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-230",
                "name": "AQUAGUARD UV Model Dr Classic + UV Kit",
                "group": "Aquaguard Spares",
                "price": 1819,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-231",
                "name": "AQUAGUARD SEDIMENT FILTER ASSY ATOM / NANO",
                "group": "Aquaguard Spares",
                "price": 562,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-232",
                "name": "AQUAGUARD UV Model Carbon Block Assy NANO MODEL",
                "group": "Aquaguard Spares",
                "price": 910,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-233",
                "name": "AQUAGUARD UV LAMP G11 T5(GWPMAQPOUV0380)",
                "group": "Aquaguard Spares",
                "price": 722,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-234",
                "name": "Aquaguard Booster Pump (2943)",
                "group": "Aquaguard Spares",
                "price": 3149,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-235",
                "name": "AQUAGUARD UV Model Dual Catridge for AG compact",
                "group": "Aquaguard Spares",
                "price": 642,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-236",
                "name": "AQUAGUARD SMPS PCB ASSY - FAF DLX / EX / DX",
                "group": "Aquaguard Spares",
                "price": 1685,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-237",
                "name": "AQUAGUARD UV MODEL DRINKING OUTLET TUBE",
                "group": "Aquaguard Spares",
                "price": 107,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-238",
                "name": "AQUAGUARD UV Carbon Block Filter (AG CLASSIC)",
                "group": "Aquaguard Spares",
                "price": 428,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-239",
                "name": "AQUAGUARD UV Model HD FILTER CATRIDGE",
                "group": "Aquaguard Spares",
                "price": 562,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-240",
                "name": "AQUAGUARD UV PHOTORESISTOR HARNESS ASSY",
                "group": "Aquaguard Spares",
                "price": 284,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-241",
                "name": "AQUAGUARD UV HEPTATURE CATRIDGE Carbon Block Assy",
                "group": "Aquaguard Spares",
                "price": 963,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-242",
                "name": "AQUAGUARD UV Model PRE SILVER CARBON FILTER ASSY",
                "group": "Aquaguard Spares",
                "price": 669,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-243",
                "name": "AQUAGUARD WEIGHT SENSOR ASSY AG (GWPMENHNC00150)",
                "group": "Aquaguard Spares",
                "price": 524,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-244",
                "name": "Aquaguard TAP",
                "group": "Aquaguard Spares",
                "price": 428,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-245",
                "name": "AQUAGUARD UV Model HD i FILTER ASSY (NANO)- 5/16\"",
                "group": "Aquaguard Spares",
                "price": 642,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-246",
                "name": "AQUAGUARD UV SOLENOID VALVE (GWPMSTRDX10055)",
                "group": "Aquaguard Spares",
                "price": 375,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-247",
                "name": "AQUAGUARD UV POST CARBON ASSY ATOM(GWPMNANO20004)",
                "group": "Aquaguard Spares",
                "price": 161,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-248",
                "name": "KENT POWP-RO MEMBRANE 8\" HIGH FLOW",
                "group": "Kent Spares",
                "price": 2943,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-249",
                "name": "KENT POWP-RO MEMBRANE WELDED 8\"",
                "group": "Kent Spares",
                "price": 2889,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-250",
                "name": "KENT UF MEM WELDED 8\"",
                "group": "Kent Spares",
                "price": 1070,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-251",
                "name": "KENT HOLLOW FIBRE MEMB. RO",
                "group": "Kent Spares",
                "price": 642,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-252",
                "name": "KENT INLINE CARBON FILTER 8\"",
                "group": "Kent Spares",
                "price": 642,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-253",
                "name": "KENT SEDIMENT FILTER 10\" (EXCELL+/ ELITE)",
                "group": "Kent Spares",
                "price": 535,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-254",
                "name": "KENT INLINE SEDIMENT FILTER 8\"",
                "group": "Kent Spares",
                "price": 642,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-255",
                "name": "KENT ACTIVATED CARBON FILTER (EXCELL+/ ELITE)",
                "group": "Kent Spares",
                "price": 535,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-256",
                "name": "KENT PUMP 100PSI/600RP",
                "group": "Kent Spares",
                "price": 2568,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-257",
                "name": "KENT POST CARBON FILTER-BLUE",
                "group": "Kent Spares",
                "price": 428,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-258",
                "name": "KENT SMPS 2.5 A 24VDC",
                "group": "Kent Spares",
                "price": 1000,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-259",
                "name": "KENT POWP - PREFILTER SEDIMENT 10\"(20334)",
                "group": "Kent Spares",
                "price": 375,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-260",
                "name": "KENT SP ELECTRONIC BALLAST AUTO FLUSH PCB(20021)",
                "group": "Kent Spares",
                "price": 1000,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-261",
                "name": "KENT SMPS 2.5 AMP (20016)",
                "group": "Kent Spares",
                "price": 1000,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-262",
                "name": "Kent TAP",
                "group": "Kent Spares",
                "price": 161,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-263",
                "name": "KENT UV ASSEMBLY WITH BARREL (20541)",
                "group": "Kent Spares",
                "price": 877,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-264",
                "name": "KENT WATER LEVEL SENSOR FLOAT(20030)",
                "group": "Kent Spares",
                "price": 268,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-265",
                "name": "KENT DIAPHRAGM PUMP E-150",
                "group": "Kent Spares",
                "price": 2996,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-266",
                "name": "Pressure Reducer Valve (PureIT)",
                "group": "Pure IT Spares",
                "price": 1069,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-267",
                "name": "PureIT GK1",
                "group": "Pure IT Spares",
                "price": 2943,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-268",
                "name": "PureIT GK2",
                "group": "Pure IT Spares",
                "price": 3744,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-269",
                "name": "PURE-IT CSF CARBON SEDIMENT FILTER()",
                "group": "Pure IT Spares",
                "price": 1124,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-270",
                "name": "PURE-IT MINERAL FILTER()",
                "group": "Pure IT Spares",
                "price": 3157,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-271",
                "name": "PURE-IT PP FITLER (SPUN FILTER) 10\" Inch(Branded)",
                "group": "Pure IT Spares",
                "price": 375,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-272",
                "name": "PURE-IT RC BOOST UV GKK()",
                "group": "Pure IT Spares",
                "price": 2943,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-273",
                "name": "PURE-IT RO+UV GKK1()",
                "group": "Pure IT Spares",
                "price": 2943,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-274",
                "name": "PURE-IT RO+UV GKK2()",
                "group": "Pure IT Spares",
                "price": 3745,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-275",
                "name": "PURE-IT UV G2 KIT()",
                "group": "Pure IT Spares",
                "price": 1605,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-276",
                "name": "Pure it TAP",
                "group": "Pure IT Spares",
                "price": 268,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-277",
                "name": "LIVPURE RO Pre-Carbon Filter(LWT12FILT10109)",
                "group": "Livepure Spares",
                "price": 589,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-278",
                "name": "LIVPURE RO MEMBRANE(LWT12MEM10009)",
                "group": "Livepure Spares",
                "price": 2943,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-279",
                "name": "LIVPURE SEDIMENT FILTER(LWT12FILT10108)",
                "group": "Livepure Spares",
                "price": 589,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-280",
                "name": "LIVPURE UV LAMP - 4WATTS (16000047)",
                "group": "Livepure Spares",
                "price": 401,
                "labour": 299
            },
            {
                "id": "water-purifier-repair-rc-281",
                "name": "PHILIPS UV MODEL BLOCK DUAL CATRIDGE (Branded)",
                "group": "Philips Spares",
                "price": 910,
                "labour": 299
            }
        ]
    }
};

export function getRateCardDefaultConfig(categorySlug, categoryName = '') {
    const def = RATE_CARD_DEFAULTS[categorySlug];
    if (def) {
        return {
            enabled: def.enabled !== false,
            title: def.title,
            labourNote: def.labourNote || '',
            items: def.items.map(it => ({ ...it }))
        };
    }
    return {
        enabled: true,
        title: categoryName ? `${categoryName} Rate Card` : 'Standard Rate Card',
        labourNote: 'All part prices include sourcing and conveyance. Applicable labour charges shown separately.',
        items: []
    };
}
