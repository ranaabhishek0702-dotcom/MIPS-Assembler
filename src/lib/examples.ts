export interface ExampleSnippet {
  id: string;
  name: string;
  code: string;
}

export const DEFAULT_MIPS_CODE = `# Starter program: press Run to assemble and execute it,
# or Step to walk through one instruction at a time.
.data
msg: .asciiz "Hello from MIPS!\\n"

.text
.globl main
main:
    li $v0, 4          # syscall 4: print string
    la $a0, msg
    syscall

    li $v0, 10         # syscall 10: exit
    syscall
`;

export const MIPS_EXAMPLES: ExampleSnippet[] = [
  {
    id: "hello-world",
    name: "Hello World",
    code: `# Hello World in MIPS assembly
.data
msg: .asciiz "Hello, World!\\n"

.text
.globl main
main:
    li $v0, 4          # syscall 4: print string
    la $a0, msg        # load address of string
    syscall

    li $v0, 10         # syscall 10: exit
    syscall
`,
  },
  {
    id: "sum-1-to-n",
    name: "Sum 1 to N",
    code: `# Sum numbers from 1 to N
.data
prompt: .asciiz "Sum from 1 to 10:\\n"

.text
.globl main
main:
    li $t0, 10         # N = 10
    li $t1, 0          # sum = 0
    li $t2, 1          # counter i = 1

loop:
    bgt $t2, $t0, done # if i > N, exit
    add $t1, $t1, $t2  # sum += i
    addi $t2, $t2, 1   # i++
    j loop

done:
    li $v0, 4          # print prompt
    la $a0, prompt
    syscall

    li $v0, 1          # print integer sum
    move $a0, $t1
    syscall

    li $v0, 10         # exit program
    syscall
`,
  },
  {
    id: "factorial",
    name: "Factorial",
    code: `# Factorial using recursion (5!)
.text
.globl main
main:
    li $a0, 5          # argument n = 5
    jal fact           # call fact(5) -> returns 120 in $v0
    move $s0, $v0      # save result in $s0

    li $v0, 1          # print integer result
    move $a0, $s0
    syscall

    li $v0, 10         # exit program
    syscall

fact:
    addi $sp, $sp, -8  # allocate stack frame
    sw $ra, 4($sp)     # save return address
    sw $a0, 0($sp)     # save argument

    slti $t0, $a0, 1   # if n < 1
    beq $t0, $zero, recurse
    li $v0, 1          # return 1
    addi $sp, $sp, 8
    jr $ra

recurse:
    addi $a0, $a0, -1  # n - 1
    jal fact           # recursive call
    lw $a0, 0($sp)     # restore n
    lw $ra, 4($sp)     # restore return address
    addi $sp, $sp, 8
    mult $a0, $v0      # n * fact(n - 1)
    mflo $v0           # return value
    jr $ra
`,
  },
  {
    id: "array-loop",
    name: "Array Loop",
    code: `# Traverse array and calculate sum
.data
array:  .word 10, 20, 30, 40, 50
length: .word 5

.text
.globl main
main:
    la $t0, array      # base address
    lw $t1, length     # array length
    li $t2, 0          # index i = 0
    li $t3, 0          # accumulator sum = 0

loop:
    beq $t2, $t1, done # if i == length, done
    sll $t4, $t2, 2    # offset = i * 4
    add $t5, $t0, $t4  # address = base + offset
    lw $t6, 0($t5)     # value = array[i]
    add $t3, $t3, $t6  # sum += value
    addi $t2, $t2, 1   # i++
    j loop

done:
    li $v0, 1          # print integer sum
    move $a0, $t3
    syscall

    li $v0, 10         # exit program
    syscall
`,
  },
  {
    id: "read-int",
    name: "Read Integer",
    code: `# Read an integer from Input (stdin) and print it back
# Enter a number in the Input panel before clicking Run.
.data
msg: .asciiz "You entered: "
nl:  .asciiz "\\n"

.text
.globl main
main:
    li $v0, 5          # syscall 5: read integer from stdin
    syscall
    move $t0, $v0      # save input integer

    li $v0, 4          # syscall 4: print string
    la $a0, msg
    syscall

    li $v0, 1          # syscall 1: print integer
    move $a0, $t0
    syscall

    li $v0, 4          # print trailing newline
    la $a0, nl
    syscall

    li $v0, 10         # syscall 10: exit
    syscall
`,
  },
];
