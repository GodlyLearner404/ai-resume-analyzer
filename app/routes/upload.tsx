import React, {type FormEvent, useState} from 'react'
import Navbar from "~/components/Navbar";
import {usePuterStore} from "~/lib/puter";
import FileUploader from "~/components/FileUploader";
import {useNavigate} from "react-router";
import {convertPdfToImage} from "~/lib/pdf2img";
import {generateUUID} from "~/lib/utils";
import {prepareInstructions} from "../../constants";

const Upload = () => {
    const { auth, isLoading, fs, ai, kv} = usePuterStore();
    const navigate = useNavigate();
    const [isProcessing, setIsProcessing] = useState(false);
    const [statusText, setStatusText] = useState('Scanning Your Resume');
    const [file, setFile] = useState<File | null>(null)
    
    const handleFileSelect = (file: File | null) => {
        setFile(file);
    }

    const sampleDes = "About the Firm: [Firm Name] is a globally recognized, \"Top Dog\" law firm specializing in complex, high-stakes matters such as corporate litigation, intellectual property, and regulatory compliance. Our competitive advantage relies heavily on secure, cutting-edge technology. Our in-house Technology team builds and maintains proprietary applications, client portals, and sophisticated data analysis tools that handle extremely sensitive and confidential information. We are committed to technological innovation and the highest standards of security.The Role: We are seeking a highly experienced and detail-oriented Frontend Developer to join our elite Technology division. You will be instrumental in translating intricate legal and business requirements into flawless, high-performance, and secure user interfaces. This role demands a strong focus on technical precision, absolute data integrity, and compliance with stringent legal and security standards. You will be responsible for the full development lifecycle of user-facing features for our mission-critical internal systems and client platforms, ensuring an outstanding and intuitive user experience for our attorneys and clients worldwide. Key Responsibilities: Your primary duties will involve designing, developing, testing, and maintaining responsive web applications using expert knowledge of HTML5, CSS3, and modern JavaScript (ES6+). You will utilize a robust front-end framework like React (highly preferred), Angular, or Vue.js to build reusable component libraries and scalable application architecture. You must excel at collaborating with our UX/UI designers and legal practice leaders to accurately translate design mockups and complex business logic into functional, pixel-perfect products. Crucially, you will integrate our applications with secure RESTful and GraphQL APIs and will be expected to maintain a security-first mindset in all your work, adhering to strict data privacy protocols and WCAG web accessibility standards. Furthermore, you will actively participate in architectural planning and conduct rigorous code reviews to maintain the exceptional quality and efficiency of our codebase, while constantly optimizing application performance for speed and scalability, especially when handling large volumes of sensitive legal data. Required Qualifications: Candidates must possess a minimum of 3+ years of professional development experience, preferably within a regulated industry like law, finance, or government. Expert proficiency in the core web technologies and deep, practical experience with a modern component-based JavaScript framework are mandatory. Strong experience with build tools, module bundlers, and version control systems like Git is essential. Experience with TypeScript for enhancing code robustness is highly desirable. We require exceptional problem-solving, debugging, and analytical abilities, coupled with the communication skills necessary to articulate technical concepts and trade-offs to non-technical stakeholders across the firm. Benefits & Compensation: We offer a top-tier salary and comprehensive benefits package reflecting the prestige of our firm and the mission-critical nature of this role, including substantial performance bonuses, premium healthcare, and generous professional development opportunities.";

    const handleAnalyze = async ({ companyName, jobTitle, jobDescription, file }: { companyName: string; jobTitle: string; jobDescription: string; file: File }) => {
        setIsProcessing(true);
        setStatusText("Uploading Resume and Converting for Preview..."); // Updated status text

        // 🌟 CONCURRENT STEP 1: Start both the main file upload AND the image conversion in parallel
        const uploadPromise = fs.upload([file]);
        const conversionPromise = convertPdfToImage(file);

        // 🌟 CONCURRENT STEP 2: Wait for both promises to resolve
        const [uploadedFile, imageFileResult] = await Promise.all([uploadPromise, conversionPromise]);

        if(!uploadedFile) {return setStatusText("Error: Failed to upload file");}
        if(!imageFileResult) {return setStatusText("Error: Failed to convert pdf to img");}

        // 1. Get the converted file/blob
        const convertedImageFile = imageFileResult.file;

        // 2. CRITICAL: Check that the extracted file/blob is NOT null
        if (!convertedImageFile) {
            const error = imageFileResult.error || "Failed to create image blob for unknown reason.";
            return setStatusText(`Error: ${error}`);
        }

        // 3. 🌟 FIX: Explicitly cast the single item to Blob before putting it in the array
        const blobToUpload = convertedImageFile as Blob;

        setStatusText("Uploading the Image Preview...");

        // Line 79
        // Pass the array containing the correctly typed Blob object
        const uploadedimage = await fs.upload([ blobToUpload ]);

        if(!uploadedimage) {return setStatusText("Error: Failed to upload image");}

        setStatusText("Preparing Data...")
        const uuid = generateUUID();
        const data = {
            id:uuid,
            resumepath: uploadedFile.path,
            // imagepath: uploadedimage.path,
            companyName, jobTitle, jobDescription,
            feedback : '',
        }

        await kv.set(`resume:${uuid}`, JSON.stringify(data));
        setStatusText("Analyzing...");

        const feedback = await ai.feedback(
            uploadedFile.path, // positional argument for 'path'
            prepareInstructions({jobTitle, jobDescription}) // positional argument for 'message'
        )

        if(!feedback) return setStatusText("Error: Failed to get a feedback");

        const feedbackText = typeof feedback.message.content === "string" ?
            feedback.message.content : feedback.message.content[0].text;

        data.feedback = JSON.parse(feedbackText);
        await kv.set(`resume:${uuid}`, JSON.stringify(data));
        setStatusText("Analysis complete redirecting...");
        console.log(data);
    }

    const handleSubmit = (e: FormEvent<HTMLFormElement>)=> {
        e.preventDefault();
        const form = e.currentTarget.closest('form');
        if(!form) return;
        const formdata = new FormData(form);

        const companyName = formdata.get('company-name') as string;
        const jobTitle = formdata.get('job-title') as string;
        const jobDescription = formdata.get('job-description') as string;

        if(!file) return;

        handleAnalyze({companyName, jobTitle, jobDescription, file});

    }

    return (
        <main className="bg-[url('/images/bg-main.svg')] bg-cover">
            <Navbar/>
            <section className="main-section">
                <div className={"page-heading py-16"}>
                    <h1>Smart Feedback for Your Dream Job</h1>
                    {isProcessing ? (
                        <>
                            <h2>{statusText}</h2>
                            <img src="images/resume-scan.gif" className={"w-full"}/>
                        </>
                    ):(
                        <>
                            <h2>Drop Your Resume for an ATS Score and improvement Tips</h2>
                        </>
                    )}
                    {!isProcessing && (
                        <form id="upload-form" onSubmit={handleSubmit} className={"flex flex-col gap-4 mt-8"}>
                            <div className={"form-div"}>
                                <label htmlFor="company-name">Company Name</label>
                                <input id="company-name" type="text" name="company-name" placeholder={"Company Name"}/>
                            </div>
                            <div className={"form-div"}>
                                <label htmlFor="job-title">Job Title</label>
                                <input id="job-title" type="text" name="job-title" placeholder={"Job Title"}/>
                            </div>
                            <div className={"form-div"}>
                                <label htmlFor="job-description">Job Description</label>
                                <textarea rows={5} id="job-description" name="job-description" placeholder={"Job Description"}/>
                            </div>
                            <div className={"form-div"}>
                                <label htmlFor="uploader">Upload Resume</label>
                                <FileUploader onFileSelect={handleFileSelect} />
                            </div>
                            <button className={"primary-button"} type="submit">Analyze Resume</button>
                        </form>
                    )}
                </div>
            </section>
        </main>
        );
};

export default Upload;