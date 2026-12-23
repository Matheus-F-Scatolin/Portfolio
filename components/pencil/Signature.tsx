import { person } from '@/lib/profile';

// The pen paths of lib/signature.ts without their outline: at nav size the
// name is drawn with one even line, so 3 KB replace 27 KB and the ink can be
// made a little heavier to stay readable.
const pen =
  'm65-575c-13 108-28 216-44 324-13 92-28 184-43 276m86-584c22 90 45 180 71 269 20 72 42 143 65 213 43-84 87-169 130-254m0 0c41-80 82-161 122-242m-3-20c-10 106-15 213-16 319m0 0c-1 100 2 200 9 300m362-296c-35-20-78-25-119-10-65 23-103 89-112 158-9 60 15 119 67 119m0 0c89 0 163-79 156-168m17-133c-12 56-17 112-15 168m0 0c2 48 9 95 21 141m205-495c-17 87-30 175-39 263-5 60-9 119-11 179-1 30 15 58 42 56m0 0c19-2 37-10 51-23m-191-299c69-4 137-9 206-16m0 0c91-8 181-20 272-34m-108-286c-12 117-24 234-36 350m0 0c-11 105-22 209-33 313m18-136c44-63 63-155 139-165 42-6 36 53 36 102m0 0c0 65-1 130-1 195m146-148c75-13 149-41 223-59-13-51-50-94-102-90-76 5-126 82-136 163-8 64 27 124 85 122m0 0c50-2 100-21 139-55m145-219c-11 56-19 113-23 170-4 56 8 115 55 112m0 0c76-6 135-77 124-152m21-140c-14 52-20 105-21 158m0 0c0 49 4 96 14 143m306-272c-21-15-42-32-68-28-39 7-75 34-76 71-2 37 38 53 64 77 25 22 51 46 45 80-7 42-51 68-96 71m0 0c-37 2-72-10-97-36m842-517c-28-39-73-66-123-61-78 8-145 68-153 145-7 73 57 119 108 168 50 47 112 94 100 164-14 79-88 136-169 140m0 0c-66 3-129-21-172-67m655-207c-24-22-54-40-88-36-76 7-124 85-132 166-7 69 35 131 101 129m0 0c48-2 95-22 131-57m337-206c-36-15-78-16-116-1-66 28-109 93-116 163-6 55 19 108 68 105m0 0c88-7 161-83 161-172m16-110c-19 55-28 112-27 169 0 44 7 88 20 130m211-486c-11 80-20 161-28 241-6 59-11 118-13 176-1 30 19 56 46 52m0 0c25-3 49-15 68-34m-198-280c48-4 96-7 144-11m0 0c64-5 127-11 191-17m98 52c-84 18-149 88-158 172-7 68 37 128 102 125 81-2 138-82 147-168 8-76-44-142-114-130m0 0c-20 4-38 14-50 30m358-359c-16 114-29 228-41 342-10 95-18 191-25 286m178-299c-10 45-17 91-21 137-5 50-7 100-5 150m50-435c12-5 24-11 35-17m77 165c-7 48-13 97-19 146-5 49-10 99-15 148m16-116c44-59 57-152 131-163 42-5 46 50 46 101 0 58 2 117 6 175';

/**
 * His handwritten name, finished and static, in the text colour with the
 * orange full stop. The name stays real text for assistive tech. Safe to use
 * from client components. The parent must be positioned.
 */
export default function Signature({ className = '' }: { className?: string }) {
  return (
    <>
      <span className="sr-only">{person.shortName}</span>
      <svg viewBox="-60 -650 5030 700" aria-hidden="true" className={className}>
        <path
          d={pen}
          fill="none"
          stroke="currentColor"
          strokeWidth={46}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx={4906} cy={-30} r={54} className="fill-signal" />
      </svg>
    </>
  );
}
