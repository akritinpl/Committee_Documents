<?php

use PHPMailer\PHPMailer\PHPMailer;

require 'PHPMailer/src/PHPMailer.php';
require 'PHPMailer/src/SMTP.php';
require 'PHPMailer/src/Exception.php';

class EmailService
{
    private static $API_KEY = "5QiA1itSsZbstf11FjMb";

    public static function handleRequest()
    {
        //echo "handled request called<br>";

        $headers = getallheaders();

        if (
            !isset($headers['Authorization']) ||
            $headers['Authorization'] !== "Bearer " . self::$API_KEY
        ) {
            http_response_code(401);
            echo json_encode(["error" => "Unauthorized"]);
            exit;
        }

        $input = json_decode(file_get_contents("php://input"), true);

        if (!isset($input['email'])) {
            http_response_code(400);
            echo json_encode(["error" => "Email is required"]);
            exit;
        }

        $email = filter_var($input['email'], FILTER_VALIDATE_EMAIL);
        $service = trim($input['service'] ?? '');
        if (!$email) {
            http_response_code(400);
            echo json_encode(["error" => "Invalid email"]);
            exit;
        }


        if (!$service) {
            http_response_code(400);
            echo json_encode(["error" => "Inavlid Service Name."]);
            exit;
        }


        self::sendEmail($email, $service, $input);
    }

    private static  function generateOTP(): string
    {
        return (string) random_int(100000, 999999);
    }


    private static function sendEmail($email, $service, $input)
    {

        if ($service == "otp") {
            self::sendOTP($email);
        } else if ($service == "uploadsuccess") {
            $firstName = $input['firstname'];
            $doc_url = $input['doc_url'];
            $doc_name = $input['doc_name'];
            self::sendUploadSuccess($email, $firstName, $doc_url, $doc_name);
        } else if ($service == "uploadfailure") {
            $firstName = $input['firstname'];
            $doc_url = $input['doc_url'];
            $doc_name = $input['doc_name'];
            self::sendUploadFailure($email, $firstName, $doc_url, $doc_name);
        } else if ($service == "passwordreset") {
            $firstName = $input['firstname'];
            $reset_link = $input['reset_link'];
            self::sendPasswordReset($email, $reset_link, $firstName);
        } else {
            http_response_code(401);
            echo json_encode(["success" => false, "message" => "Service not allowed"]);
        }
    }

    //This is helper function for the PHPMailer library    
    private static function createMailer($email)
    {
        try {

            $mail = new PHPMailer(true);

            //echo json_encode(["step" => "mailer created"]);
            //flush();

            $mail->isSMTP();
            $mail->Host = 'facmail.gettysburg.edu';
            $mail->SMTPAuth = true;
            $mail->Username = 'committeedocs@cc.gettysburg.edu';
            $mail->Password = 'V9m$2qL!fA7#xP3r';
            $mail->Port = 587;
            $mail->SMTPSecure = true;
            $mail->SMTPDebug = 0;
            $mail->Debugoutput = 'html';
            $mail->SMTPAutoTLS = true;
            $mail->isHTML(true);

            $mail->SMTPOptions = [
                'ssl' => [
                    'verify_peer' => false,
                    'verify_peer_name' => false,
                    'allow_self_signed' => true
                ]
            ];

            // echo json_encode(["step" => "smtp configured"]);
            // flush();

            $mail->setFrom('committeedocs@cc.gettysburg.edu', 'Committee Documents');
            $mail->addAddress($email);

            return $mail;
        } catch (Throwable $e) {
            throw $e;
        }
    }


    private static function sendOTP($email)
    {
        try {

            $otp = self::generateOTP();

            $mail = self::createMailer($email);
            $body = "
                        <p>Your One-Time Password (OTP) is:</p>
                        <h2 style='color:#ffa500;'>$otp</h2>
                        <p>This code will expire in 10 minutes.</p>
                        ";


            $mail->Subject = 'CommitteeDocs: OTP';
            $mail->Body = self::emailTemplate("OTP Verification for Committee Documents", $body);
            $mail->send();
            http_response_code(201);
            echo json_encode(["success" => true, "otp" => $otp]);
        } catch (Throwable $e) {
            http_response_code(404);
            echo json_encode(["success" => false, "message" => "Internal Library not working to send the OTP"]);
        }
    }

    private static function sendUploadSuccess($email, $firstName, $doc_url, $doc_name)
    {
        try {
            $mail = self::createMailer($email);
            $body = "
                        <p>Hi $firstName,</p>
                        <p class='success'> $doc_name document has been uploaded successfully.</p>
                         <p>You can view or download your document by clicking the button below:</p>
                         <a href='$doc_url' 
                               style='display:inline-block;padding:10px 15px;background:#007BFF;color:white;text-decoration:none;border-radius:5px;'>
                               View Document
                            </a>
                        ";



            $mail->Subject = 'CommitteeDocs: Upload Success';
            $mail->Body = self::emailTemplate("Uploaded Successful", $body);
            $mail->send();
            http_response_code(201);
            echo json_encode(["success" => true, "message" => "Successfully send an email."]);
        } catch (Throwable $e) {
            http_response_code(404);
            echo json_encode(["success" => false, "message" => "$e"]);
        }
    }

    private static function sendUploadFailure($email)
    {
        try {
            $mail = self::createMailer($email);

            $mail->Subject = 'CommitteeDocs: Upload Failure';
            $mail->Body = 'Documents was unable to processed.';
            $mail->send();

            http_response_code(201);
            echo json_ecnode(["success" => true, "message" => "Successfully sent and email."]);
        } catch (Throwable $e) {
            http_response_code(404);
            echo json_encode(["success" => false, "message" => "Internal Email Sender Library not working for upload failure email."]);
        }
    }


    private static function sendPasswordReset($email, $reset_link, $firstname)
    {
        try {
            $mail = self::createMailer($email);

            $mail->Subject = 'CommitteeDocs: Password Reset';
            $body = "
                    <p>Hi $firstname,</p>

                    <p class='info'>We received a request to reset your password.</p>

                    <p>You can reset your password by clicking the button below:</p>

                    <a href='$reset_link' 
                       style='display:inline-block;padding:10px 15px;background:#007BFF;color:white;text-decoration:none;border-radius:5px;'>
                       Reset Password
                    </a>

                    <p style='color:#ffa500;font-weight: bold;'>If you did not request this, please ignore this email. Your account will remain secure.</p>

                    <p>For security reasons, this link may expire after some time.</p>
                ";

            $mail->Body = self::emailTemplate("Password Reset", $body);
            $mail->send();

            http_response_code(201);
            echo json_encode(["success" => true, "message" => "Successfully sent password reset email."]);
        } catch (Throwable $e) {
            http_response_code(404);
            echo json_encode(["success" => false, "message" => "Internal Email Sender Library not working for password reset email."]);
        }
    }



    private static function emailTemplate($title, $bodyContent)
    {
        return "
                  <html>
                    <head>
                        <style>
                            body {
                                font-family: Arial, sans-serif;
                                background-color: #f4f4f4;
                                padding: 20px;
                            }
                            .container {
                                max-width: 600px;
                                background: white;
                                padding: 20px;
                                border-radius: 10px;
                                margin: auto;
                                box-shadow: 0 2px 8px rgba(0,0,0,0.1);
                            }
                            .header {
                                font-size: 20px;
                                font-weight: bold;
                                margin-bottom: 15px;
                            }
                            .footer {
                                margin-top: 20px;
                                font-size: 12px;
                                color: gray;
                            }
                            .btn {
                                display: inline-block;
                                padding: 10px 15px;
                                background: #007BFF;
                                color: white;
                                text-decoration: none;
                                border-radius: 5px;
                            }
                            .success { color: green; }
                            .error { color: red; }
                        </style>
                    </head>
                    <body>
                        <div class='container'>
                            <div class='header'>$title</div>
                            <div>$bodyContent</div>
                            <div class='footer'>© Committee Documents</div>
                        </div>
                    </body>
                    </html>
                ";
    }
}
